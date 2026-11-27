import 'dotenv/config'
import ExcelJS from 'exceljs'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../generated/prisma/client'
import { Dinero } from '../src/shared/dominio/dinero'
import { preciosDesdeElMargen, RECARGO_DE_LISTA } from '../src/modules/precios/domain/desde-el-margen'
import { construirTextoBusqueda } from '../src/shared/dominio/texto-busqueda'
import { PASO } from '../src/shared/dominio/orden-de-la-lista'

/**
 * Carga inicial (o actualización) del catálogo desde tu propio Excel o CSV.
 *
 *   pnpm importar:catalogo "<archivo.xlsx|.csv>"            -> sólo muestra qué haría
 *   pnpm importar:catalogo "<archivo.xlsx|.csv>" --aplicar  -> escribe en la base
 *
 * La primera fila son los encabezados. Sólo `codigo` y `nombre` son
 * obligatorios; el resto es opcional y el orden de las columnas no importa:
 *
 *   codigo, nombre, categoria, subcategoria, marca, medida, unidad,
 *   codigo_barras, costo, margen, precio, stock, stock_minimo
 *
 * Reglas:
 *  - El artículo se identifica por `codigo`. Si ya existe se actualiza; si no,
 *    se crea. Subir el mismo archivo dos veces no duplica nada.
 *  - El precio de contado sale de `costo` y `margen` (%), con la misma cuenta
 *    que usa la app. Si no hay margen pero hay `precio`, se toma el precio tal
 *    cual. El precio de lista es el de contado más el recargo de lista.
 *  - Las categorías que no existan se crean.
 *  - Una fila sin código o sin nombre se informa y se saltea.
 *
 * Para correcciones masivas sobre lo ya cargado está el par
 * `pnpm exportar:lista` / `pnpm importar:lista`.
 */

const COLUMNAS = [
  'codigo',
  'nombre',
  'categoria',
  'subcategoria',
  'marca',
  'medida',
  'unidad',
  'codigo_barras',
  'costo',
  'margen',
  'precio',
  'stock',
  'stock_minimo',
] as const
type Columna = (typeof COLUMNAS)[number]
type Fila = Partial<Record<Columna, string>> & { nroFila: number }

function normalizarEncabezado(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_')
}

function aSlug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** "1.234,50" o "1234.50" -> 1234.5. Vacío -> null. */
function numero(texto: string | undefined): number | null {
  if (texto === undefined) return null
  let t = texto.replace(/[$\s]/g, '')
  if (t === '') return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

function partirCsv(linea: string, sep: string): string[] {
  const celdas: string[] = []
  let actual = ''
  let entreComillas = false
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]!
    if (c === '"') {
      if (entreComillas && linea[i + 1] === '"') {
        actual += '"'
        i++
      } else entreComillas = !entreComillas
    } else if (c === sep && !entreComillas) {
      celdas.push(actual)
      actual = ''
    } else actual += c
  }
  celdas.push(actual)
  return celdas.map((x) => x.trim())
}

async function leerFilas(ruta: string): Promise<Fila[]> {
  let tabla: string[][]
  if (extname(ruta).toLowerCase() === '.csv') {
    const texto = (await readFile(ruta, 'utf8')).replace(new RegExp('^' + String.fromCharCode(0xfeff)), '')
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim() !== '')
    const sep = (lineas[0] ?? '').split(';').length > (lineas[0] ?? '').split(',').length ? ';' : ','
    tabla = lineas.map((l) => partirCsv(l, sep))
  } else {
    const libro = new ExcelJS.Workbook()
    await libro.xlsx.readFile(ruta)
    const hoja = libro.worksheets[0]
    if (!hoja) throw new Error('El Excel no tiene hojas.')
    tabla = []
    hoja.eachRow({ includeEmpty: false }, (fila) => {
      const valores: string[] = []
      fila.eachCell({ includeEmpty: true }, (celda, col) => {
        const v = celda.value
        const texto =
          v === null || v === undefined
            ? ''
            : typeof v === 'object' && 'result' in v
              ? String(v.result ?? '')
              : typeof v === 'object' && 'text' in v
                ? String(v.text)
                : String(v)
        valores[col - 1] = texto.trim()
      })
      tabla.push(Array.from(valores, (x) => x ?? ''))
    })
  }

  const [encabezados, ...resto] = tabla
  if (!encabezados) throw new Error('El archivo está vacío.')
  const indice = new Map<Columna, number>()
  encabezados.forEach((e, i) => {
    const n = normalizarEncabezado(e) as Columna
    if ((COLUMNAS as readonly string[]).includes(n)) indice.set(n, i)
  })
  for (const obligatoria of ['codigo', 'nombre'] as const) {
    if (!indice.has(obligatoria)) {
      throw new Error(`Falta la columna "${obligatoria}". Encabezados válidos: ${COLUMNAS.join(', ')}`)
    }
  }
  return resto.map((celdas, i) => {
    const fila: Fila = { nroFila: i + 2 }
    for (const [col, pos] of indice) {
      const v = (celdas[pos] ?? '').trim()
      if (v !== '') fila[col] = v
    }
    return fila
  })
}

function conectar(): PrismaClient {
  const url = process.env['DIRECT_DATABASE_URL'] ?? process.env['DATABASE_URL']
  if (!url) throw new Error('Falta DATABASE_URL en el entorno (.env).')
  const adapter = /neon\.tech/.test(url)
    ? new PrismaNeon({ connectionString: url })
    : new PrismaPg({ connectionString: url })
  return new PrismaClient({ adapter })
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const aplicar = args.includes('--aplicar')
  const ruta = args.find((a) => !a.startsWith('--'))
  if (!ruta) {
    console.error('Falta la ruta del archivo.\n  pnpm importar:catalogo "<archivo.xlsx|.csv>" [--aplicar]')
    process.exit(1)
  }

  const filas = await leerFilas(ruta)
  const validas = filas.filter((f) => f.codigo && f.nombre)
  const salteadas = filas.filter((f) => !(f.codigo && f.nombre))
  const repetidos = validas.filter((f, i) => validas.findIndex((g) => g.codigo === f.codigo) !== i)

  const prisma = conectar()
  try {
    const existentes = new Map(
      (await prisma.producto.findMany({ select: { id: true, codigoInterno: true } })).map((p) => [
        p.codigoInterno,
        p.id,
      ]),
    )
    const nuevos = validas.filter((f) => !existentes.has(f.codigo!))
    console.log(`Filas leídas: ${filas.length}`)
    console.log(`  a crear: ${nuevos.length}`)
    console.log(`  a actualizar: ${validas.length - nuevos.length}`)
    if (salteadas.length) {
      console.log(`  salteadas (sin código o sin nombre): filas ${salteadas.map((f) => f.nroFila).join(', ')}`)
    }
    if (repetidos.length) {
      console.log(`  códigos repetidos (gana la última fila): ${[...new Set(repetidos.map((f) => f.codigo))].join(', ')}`)
    }
    if (!aplicar) {
      console.log('\nNo se escribió nada. Con --aplicar se carga.')
      return
    }

    const categorias = new Map<string, string>()
    for (const c of await prisma.categoria.findMany({ select: { id: true, nombre: true } })) {
      categorias.set(c.nombre.toLowerCase(), c.id)
    }
    let orden = ((await prisma.producto.aggregate({ _max: { orden: true } }))._max.orden ?? 0) + PASO

    for (const f of validas) {
      let categoriaId: string | null = null
      if (f.categoria) {
        const clave = f.categoria.toLowerCase()
        if (!categorias.has(clave)) {
          const creada = await prisma.categoria.create({
            data: { nombre: f.categoria, slug: aSlug(f.categoria) || `cat-${categorias.size + 1}` },
          })
          categorias.set(clave, creada.id)
        }
        categoriaId = categorias.get(clave)!
      }

      const costoNum = numero(f.costo)
      const margen = numero(f.margen)
      const precioNum = numero(f.precio)
      const costo = Dinero.desde(String(costoNum ?? 0))
      let precioEfectivo: Dinero | null = null
      let precioLista: Dinero | null = null
      if (margen !== null && costo.esPositivo()) {
        const p = preciosDesdeElMargen(costo, margen)
        precioEfectivo = p.precioEfectivo
        precioLista = p.precioLista
      } else if (precioNum !== null) {
        precioEfectivo = Dinero.desde(String(precioNum)).redondearAPrecio()
        precioLista = precioEfectivo.multiplicarPor(RECARGO_DE_LISTA).redondearAPrecio()
      }

      const datos = {
        nombre: f.nombre!,
        marca: f.marca ?? null,
        subcategoria: f.subcategoria ?? null,
        medida: f.medida ?? null,
        unidadMedida: (f.unidad ?? 'UN').toUpperCase(),
        codigoBarras: f.codigo_barras ?? null,
        categoriaId,
        textoBusqueda: construirTextoBusqueda({
          nombre: f.nombre!,
          codigoInterno: f.codigo!,
          grupo: f.marca ?? null,
          extras: [f.medida, f.marca, f.subcategoria],
        }),
        ...(costoNum !== null ? { costo: costo.aString(), costoActualizadoEn: new Date() } : {}),
        ...(margen !== null ? { margenPct: String(margen) } : {}),
        ...(precioEfectivo && precioLista
          ? {
              precioEfectivo: precioEfectivo.aString(),
              precioLista: precioLista.aString(),
              precioActualizadoEn: new Date(),
            }
          : {}),
        ...(numero(f.stock) !== null ? { stock: String(numero(f.stock)) } : {}),
        ...(numero(f.stock_minimo) !== null ? { stockMinimo: String(numero(f.stock_minimo)) } : {}),
      }

      if (existentes.has(f.codigo!)) {
        await prisma.producto.update({ where: { codigoInterno: f.codigo! }, data: datos })
      } else {
        const creado = await prisma.producto.create({
          data: { ...datos, codigoInterno: f.codigo!, orden },
        })
        existentes.set(f.codigo!, creado.id)
        orden += PASO
      }
    }
    console.log(`\nListo: ${validas.length} artículos cargados.`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

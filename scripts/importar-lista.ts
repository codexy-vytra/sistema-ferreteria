import 'dotenv/config'
import ExcelJS from 'exceljs'
import { writeFile, mkdir } from 'node:fs/promises'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { Prisma, PrismaClient } from '../generated/prisma/client'
import { Dinero } from '../src/shared/dominio/dinero'
import {
  preciosDesdeElMargen,
  RECARGO_DE_LISTA,
} from '../src/modules/precios/domain/desde-el-margen'
import { construirTextoBusqueda } from '../src/shared/dominio/texto-busqueda'
import { propagarCostos } from '../src/modules/precios/application/costos-derivados'
import { crearRepoCostosDerivados } from '../src/modules/precios/infrastructure/costos-derivados.prisma.repo'
import { PASO } from '../src/shared/dominio/orden-de-la-lista'

/**
 * Sube la lista corregida a mano en el Excel.
 *
 *   pnpm importar:lista "<ruta.xlsx>"            -> solo muestra qué cambiaría
 *   pnpm importar:lista "<ruta.xlsx>" --aplicar  -> escribe
 *
 * Es la vuelta de `pnpm exportar:lista`. Baja la lista, se corrige todo
 * junto en el Excel —nombres, categorías, orden, colores, márgenes— y vuelve.
 *
 * Tres reglas que hacen que subir sea seguro:
 *
 *  - **Los artículos se encuentran por el CÓDIGO.** Es la identidad y no
 *    cambia nunca. Una fila con un código que no está en la base se informa
 *    y no se toca: subir el archivo no puede crear productos por accidente.
 *  - **El orden de las filas es el orden de la lista.** Mover filas en el
 *    Excel mueve los artículos, que es como se corre una categoría entera.
 *  - **El precio se recalcula SOLO si cambió el costo o el margen.** Si no,
 *    se deja como está. Recalcular todo cada vez movería miles de precios
 *    unos centavos por el redondeo, sin que nadie lo haya pedido.
 *
 * Sin `--aplicar` no escribe nada y deja el detalle en
 * `docs/importacion/lista-subida.csv`.
 */

const HOJA = 'LISTA'

/** Las columnas, por su título. Se buscan por nombre y no por posición. */
const TITULOS = {
  codigo: 'CÓDIGO',
  categoria: 'CATEGORÍA',
  subcategoria: 'SUBCATEGORÍA',
  nombre: 'PRODUCTO',
  medida: 'MEDIDA',
  color: 'COLOR',
  marca: 'MARCA',
  codigoProveedor: 'CÓD. PROV.',
  costo: 'COSTO',
  margen: '% GANANCIA',
  unidades: 'X UNID.',
  precioBulto: 'EFECTIVO BULTO',
  unidadesBulto: 'X BULTO',
  precioKilo: 'EFECTIVO X KG',
  activo: 'ACTIVO',
} as const

type Clave = keyof typeof TITULOS

function crearPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  const adapter = /neon\.tech/.test(url)
    ? new PrismaNeon({ connectionString: url })
    : new PrismaPg({ connectionString: url })
  return new PrismaClient({ adapter })
}

function texto(celda: ExcelJS.Cell | undefined): string {
  const v = celda?.value
  if (v === null || v === undefined) return ''
  if (typeof v === 'object' && 'richText' in v) {
    return (v.richText as { text: string }[]).map((t) => t.text).join('')
  }
  if (typeof v === 'object' && 'result' in v) return String(v.result ?? '')
  return String(v).trim()
}

function numero(celda: ExcelJS.Cell | undefined): number | null {
  const v = celda?.value
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'object' && v && 'result' in v && typeof v.result === 'number') {
    return Number.isFinite(v.result) ? v.result : null
  }
  const t = texto(celda).replace(/\./g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

const oNulo = (s: string) => (s === '' ? null : s)

/**
 * El color con el que está pintada una celda, si lo está.
 *
 * Pintar es más rápido que escribir —un clic con el balde contra nueve
 * letras— así que es la forma en que se marcan los colores. Se lee el
 * relleno sólido; un relleno por tema de Excel no trae el tono a la vista,
 * así que se informa aparte en vez de adivinarlo.
 */
function colorPintado(celda: ExcelJS.Cell | undefined): {
  hex: string | null
  porTema: boolean
} {
  const relleno = celda?.fill
  if (!relleno || relleno.type !== 'pattern' || relleno.pattern !== 'solid') {
    return { hex: null, porTema: false }
  }
  const fg = relleno.fgColor
  if (!fg) return { hex: null, porTema: false }
  if (typeof fg.argb !== 'string' || fg.argb.length !== 8) {
    return { hex: null, porTema: typeof fg.argb !== 'string' }
  }

  // Blanco puro es "sin pintar": Excel deja ese relleno al limpiar una
  // celda, y tomarlo por el color blanco marcaría media lista.
  if (fg.argb.toUpperCase().endsWith('FFFFFF')) return { hex: null, porTema: false }

  // Se guarda el color CRUDO, tal cual la celda. La lista lo aclara al
  // dibujarlo; guardarlo aclarado haría que cada viaje de ida y vuelta lo
  // aclarase un poco más.
  return { hex: `#${fg.argb.slice(2).toLowerCase()}`, porTema: false }
}

function csv(valor: unknown): string {
  const s = valor === null || valor === undefined ? '' : String(valor)
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

async function main() {
  const args = process.argv.slice(2)
  const aplicar = args.includes('--aplicar')
  const ruta = args.find((a) => !a.startsWith('--'))
  if (!ruta) {
    console.error('Falta la ruta.\n  pnpm importar:lista "<ruta.xlsx>" [--aplicar]')
    process.exit(1)
  }

  const libro = new ExcelJS.Workbook()
  await libro.xlsx.readFile(ruta)
  const hoja = libro.getWorksheet(HOJA)
  if (!hoja) throw new Error(`No está la hoja "${HOJA}". ¿Es el archivo que bajó el sistema?`)

  // ── Dónde quedó cada columna ──
  //
  // Por título y no por posición: alguien puede mover una columna de lugar o
  // agregar una propia, y eso no tiene por qué romper nada.
  const donde = new Map<Clave, number>()
  const encabezado = hoja.getRow(1)
  for (let c = 1; c <= hoja.columnCount; c++) {
    const t = texto(encabezado.getCell(c)).toUpperCase()
    for (const [clave, titulo] of Object.entries(TITULOS)) {
      if (t === titulo.toUpperCase()) donde.set(clave as Clave, c)
    }
  }
  const faltan = (Object.keys(TITULOS) as Clave[]).filter((k) => !donde.has(k))
  if (faltan.length > 0) {
    throw new Error(`Faltan columnas en el Excel: ${faltan.map((k) => TITULOS[k]).join(', ')}`)
  }

  const celda = (fila: ExcelJS.Row, clave: Clave) => fila.getCell(donde.get(clave)!)

  // ── Leer las filas, en el orden en que están ──
  interface Fila {
    nroFila: number
    posicion: number
    codigo: string
    valores: Record<Clave, string>
    costo: number | null
    margen: number | null
    /** El color con el que se pintó la celda, si se pintó. */
    pintado: string | null
    /** Arriba de esta fila quedó un renglón en blanco: empieza otro grupo. */
    abreGrupo: boolean
    pintadoPorTema: boolean
    unidades: number | null
    precioBulto: number | null
    unidadesBulto: number | null
    precioKilo: number | null
  }

  const filas: Fila[] = []
  let posicion = 0
  // La fila en blanco es como se separa un grupo del siguiente, igual que en
  // la planilla de papel. Se anota en el artículo que viene abajo.
  let huecoPendiente = false
  let ultimaConCodigo = 0

  hoja.eachRow({ includeEmpty: false }, (fila, nroFila) => {
    if (nroFila === 1) return
    const codigo = texto(celda(fila, 'codigo'))
    if (!codigo) {
      huecoPendiente = true
      return
    }
    // Una fila del todo vacía ni llega acá —`includeEmpty: false` la
    // saltea— así que el salto en la numeración también cuenta como corte.
    const abreGrupo = huecoPendiente || (ultimaConCodigo > 0 && nroFila > ultimaConCodigo + 1)
    huecoPendiente = false
    ultimaConCodigo = nroFila
    posicion++
    const valores = Object.fromEntries(
      (Object.keys(TITULOS) as Clave[]).map((k) => [k, texto(celda(fila, k))]),
    ) as Record<Clave, string>
    const pintura = colorPintado(celda(fila, 'color'))
    filas.push({
      nroFila,
      posicion,
      codigo,
      valores,
      pintado: pintura.hex,
      pintadoPorTema: pintura.porTema,
      // Del primero no se sabe: el Excel no puede tener una fila en blanco
      // arriba de la primera, así que lo que diga el archivo no es
      // información. Se resuelve más abajo dejándole lo que ya tenía.
      abreGrupo,
      costo: numero(celda(fila, 'costo')),
      margen: numero(celda(fila, 'margen')),
      unidades: numero(celda(fila, 'unidades')),
      precioBulto: numero(celda(fila, 'precioBulto')),
      unidadesBulto: numero(celda(fila, 'unidadesBulto')),
      precioKilo: numero(celda(fila, 'precioKilo')),
    })
  })

  console.log(`\nFilas con código en el Excel: ${filas.length}`)

  const pintadas = filas.filter((f) => f.pintado !== null).length
  const porTema = filas.filter((f) => f.pintadoPorTema).length
  if (pintadas > 0) console.log(`  celdas de color pintadas: ${pintadas}`)
  if (porTema > 0) {
    // Un color de tema de Excel no trae el tono en el archivo: viene como
    // "el tercero de la paleta". Adivinarlo sería ponerle cualquier cosa.
    console.log(
      `  pintadas con un color de TEMA: ${porTema} (no se puede leer el tono; usá los colores estándar o escribí el nombre)`,
    )
  }

  const repetidos = filas.filter((f, i) => filas.findIndex((o) => o.codigo === f.codigo) !== i)
  if (repetidos.length > 0) {
    throw new Error(
      `Hay ${repetidos.length} códigos repetidos (el primero es ${repetidos[0]!.codigo}, fila ${repetidos[0]!.nroFila}). ` +
        'No se escribió nada: con un código en dos filas no se sabe cuál vale.',
    )
  }

  // ── Comparar con la base ──
  const prisma = crearPrisma()
  try {
    const productos = await prisma.producto.findMany({
      where: { eliminadoEn: null },
      select: {
        id: true,
        codigoInterno: true,
        orden: true,
        abreGrupo: true,
        subcategoria: true,
        subdivision: true,
        nombre: true,
        medida: true,
        color: true,
        marca: true,
        costo: true,
        margenPct: true,
        precioEfectivo: true,
        precioLista: true,
        unidadesPorPrecio: true,
        otrosPrecios: {
          select: { id: true, cantidad: true, unidad: true, precioEfectivo: true },
        },
        costoDivisor: true,
        costoDesdeId: true,
        costoDesdePrecioId: true,
        activo: true,
        codigosExternos: true,
        proveedores: {
          where: { esPrincipal: true },
          select: { codigoProveedor: true, proveedor: { select: { nombre: true } } },
          take: 1,
        },
      },
    })
    const porCodigo = new Map(productos.map((p) => [p.codigoInterno, p]))

    // ¿Se movió alguna fila?
    //
    // Se compara la SECUENCIA, no los números. El orden guardado tiene
    // huecos de cuando se movió una categoría desde la pantalla, así que
    // volver a numerar de a mil daría otros valores para la misma lista: un
    // viaje de ida y vuelta sin tocar nada ensuciaría siete mil filas.
    const enLaBase = [...productos].sort((a, b) => a.orden - b.orden).map((p) => p.codigoInterno)
    const enElArchivo = filas.map((f) => f.codigo)
    const seMovioAlgo =
      enLaBase.length !== enElArchivo.length || enLaBase.some((c, i) => c !== enElArchivo[i])
    if (seMovioAlgo) {
      console.log('El orden de las filas cambió: se vuelve a numerar la lista entera.')
    }

    interface Cambio {
      id: string
      codigo: string
      orden: number
      abreGrupo: boolean
      subcategoria: string | null
      subdivision: string | null
      nombre: string
      medida: string | null
      color: string | null
      marca: string | null
      costo: string
      margen: string | null
      precioEfectivo: string
      precioLista: string
      unidades: number | null
      precioBulto: string | null
      unidadesBulto: number | null
      precioKilo: string | null
      /** Las filas de `PrecioPorCantidad` que ya tenía, si tenía. */
      idBulto: string | null
      idKilo: string | null
      activo: boolean
      texto: string
      /** Qué cambió, para el informe. */
      que: string[]
    }

    const cambios: Cambio[] = []
    const desconocidos: string[] = []
    /** Costos que salen de una medida cerrada y se quisieron cambiar en el Excel. */
    const costosQueSalenDeOtro: string[] = []
    let sinCambios = 0

    for (const f of filas) {
      const p = porCodigo.get(f.codigo)
      if (!p) {
        desconocidos.push(`${f.codigo} (fila ${f.nroFila})`)
        continue
      }

      const v = f.valores
      const nombre = v.nombre || p.nombre
      // El Excel tiene lugar para dos de los otros precios: el bulto --el
      // más grande de los que se cuentan-- y el kilo.
      const bulto =
        p.otrosPrecios
          .filter((o) => o.unidad === 'UN')
          .sort((a, b) => Number(b.cantidad) - Number(a.cantidad))[0] ?? null
      const kilo = p.otrosPrecios.find((o) => o.unidad === 'KG' && Number(o.cantidad) === 1) ?? null
      const plata = (n: number | null) => (n === null ? null : Dinero.desde(String(n)).aString())
      const plataGuardada = (d: { toString(): string } | undefined) =>
        d === undefined ? null : Dinero.desde(d.toString()).aString()
      // Un costo que sale de la medida cerrada no se toma del Excel: es la
      // celda en rojo, y lo que se carga es el costo del rollo o de la caja.
      // Tomarlo duraría hasta la próxima actualización de la medida cerrada.
      const saleDeOtro =
        p.costoDivisor !== null && (p.costoDesdeId !== null || p.costoDesdePrecioId !== null)
      const delExcel =
        f.costo === null ? Dinero.desde(p.costo.toString()) : Dinero.desde(String(f.costo))
      const costoGuardado = Dinero.desde(p.costo.toString())
      if (saleDeOtro && !delExcel.esIgualA(costoGuardado)) {
        costosQueSalenDeOtro.push(`${f.codigo} (fila ${f.nroFila})`)
      }
      const costo = saleDeOtro ? costoGuardado : delExcel
      const margen = f.margen

      // El precio se recalcula SOLO si cambió el costo o el margen. Si no, se
      // deja como está: recalcular todo cada vez movería miles de precios
      // unos centavos por el redondeo, sin que nadie lo haya pedido.
      const costoCambio = costo.aString() !== Dinero.desde(p.costo.toString()).aString()
      const margenCambio =
        margen !== null && (p.margenPct === null || Number(p.margenPct) !== margen)

      let precioEfectivo = Dinero.desde(p.precioEfectivo.toString())
      let precioLista = Dinero.desde(p.precioLista.toString())
      if ((costoCambio || margenCambio) && margen !== null && costo.esPositivo()) {
        const calculados = preciosDesdeElMargen(costo, margen)
        precioEfectivo = calculados.precioEfectivo
        precioLista = calculados.precioLista
      }

      // Lo que vale es el RELLENO; si no hay, el hexadecimal escrito.
      //
      // El relleno manda porque es la forma rápida de marcarlo: pintar es un
      // clic. Pintando una celda que decía otra cosa, gana lo que se ve.
      const escrito = oNulo(v.color.trim().toLowerCase())
      const color =
        f.pintado ?? (escrito !== null && /^#[0-9a-f]{6}$/.test(escrito) ? escrito : null)

      const nuevo = {
        orden: seMovioAlgo ? f.posicion * PASO : p.orden,
        // Ver `abreGrupo` al leer las filas: del primero no hay dato.
        abreGrupo: f.posicion === 1 ? p.abreGrupo : f.abreGrupo,
        subcategoria: oNulo(v.categoria),
        subdivision: oNulo(v.subcategoria),
        nombre,
        medida: oNulo(v.medida),
        color,
        marca: oNulo(v.marca),
        costo: costo.aString(),
        margen: margen === null ? null : String(margen),
        precioEfectivo: precioEfectivo.aString(),
        precioLista: precioLista.aString(),
        unidades: f.unidades,
        precioBulto: plata(f.precioBulto),
        unidadesBulto: f.unidadesBulto,
        precioKilo: plata(f.precioKilo),
        activo: v.activo.toUpperCase() !== 'NO',
      }

      const viejo = {
        orden: p.orden,
        abreGrupo: p.abreGrupo,
        subcategoria: p.subcategoria,
        subdivision: p.subdivision,
        nombre: p.nombre,
        medida: p.medida,
        color: p.color,
        marca: p.marca,
        costo: Dinero.desde(p.costo.toString()).aString(),
        margen: p.margenPct === null ? null : String(Number(p.margenPct)),
        precioEfectivo: Dinero.desde(p.precioEfectivo.toString()).aString(),
        precioLista: Dinero.desde(p.precioLista.toString()).aString(),
        unidades: p.unidadesPorPrecio,
        precioBulto: plataGuardada(bulto?.precioEfectivo),
        unidadesBulto: bulto === null ? null : Number(bulto.cantidad),
        precioKilo: plataGuardada(kilo?.precioEfectivo),
        activo: p.activo,
      }

      const que = (Object.keys(nuevo) as (keyof typeof nuevo)[]).filter(
        (k) => nuevo[k] !== viejo[k],
      )
      if (que.length === 0) {
        sinCambios++
        continue
      }

      cambios.push({
        id: p.id,
        codigo: p.codigoInterno,
        ...nuevo,
        idBulto: bulto?.id ?? null,
        idKilo: kilo?.id ?? null,
        // El nombre viejo sigue entrando al texto de búsqueda: quien lo
        // buscaba como estaba lo tiene que seguir encontrando.
        texto: construirTextoBusqueda({
          nombre: nuevo.nombre,
          codigoInterno: p.codigoInterno,
          grupo: nuevo.marca ?? p.proveedores[0]?.proveedor.nombre ?? null,
          extras: [p.nombre, p.medida, nuevo.medida, p.marca, nuevo.marca, ...p.codigosExternos],
        }),
        que: que.map(String),
      })
    }

    const enElExcel = new Set(filas.map((f) => f.codigo))
    const noVinieron = productos.filter((p) => !enElExcel.has(p.codigoInterno))

    console.log(`Productos en la base:        ${productos.length}`)
    console.log(`  cambian:                   ${cambios.length}`)
    console.log(`  igual que estaban:         ${sinCambios}`)
    if (desconocidos.length > 0) {
      console.log(`  códigos que no existen:    ${desconocidos.length}  (no se tocan)`)
      for (const d of desconocidos.slice(0, 5)) console.log(`      ${d}`)
    }
    if (costosQueSalenDeOtro.length > 0) {
      console.log(
        `  costos que salen de una medida cerrada: ${costosQueSalenDeOtro.length}  (no se toman: se cambia la medida cerrada)`,
      )
      for (const c of costosQueSalenDeOtro.slice(0, 5)) console.log(`      ${c}`)
    }
    if (noVinieron.length > 0) {
      console.log(`  en la base y no en el Excel: ${noVinieron.length}  (se dejan como están)`)
    }

    const porCampo = new Map<string, number>()
    for (const c of cambios) for (const q of c.que) porCampo.set(q, (porCampo.get(q) ?? 0) + 1)
    if (porCampo.size > 0) {
      console.log('\nQué cambia:')
      for (const [q, n] of [...porCampo].sort((a, b) => b[1] - a[1])) {
        console.log(`  ${String(n).padStart(6)}  ${q}`)
      }
    }

    await mkdir('docs/importacion', { recursive: true })
    await writeFile(
      'docs/importacion/lista-subida.csv',
      [
        [
          'codigo',
          'cambia',
          'categoria',
          'subcategoria',
          'nombre',
          'medida',
          'color',
          'marca',
          'costo',
          'margen',
          'efectivo',
          'lista',
        ],
        ...cambios.map((c) => [
          c.codigo,
          c.que.join(' '),
          c.subcategoria ?? '',
          c.subdivision ?? '',
          c.nombre,
          c.medida ?? '',
          c.color ?? '',
          c.marca ?? '',
          c.costo,
          c.margen ?? '',
          c.precioEfectivo,
          c.precioLista,
        ]),
      ]
        .map((f) => f.map(csv).join(','))
        .join('\n'),
      'utf8',
    )
    console.log('\n  informe: docs/importacion/lista-subida.csv')

    if (!aplicar) {
      console.log('\nNo se escribió nada. Con --aplicar se aplica.\n')
      return
    }

    const LOTE = 400
    for (let i = 0; i < cambios.length; i += LOTE) {
      const lote = cambios.slice(i, i + LOTE)
      const valores = Prisma.join(
        lote.map(
          (c) => Prisma.sql`(${c.id}, ${c.orden}::int, ${c.abreGrupo}::boolean,
            ${c.subcategoria}::text,
            ${c.subdivision}::text, ${c.nombre}::text, ${c.medida}::text, ${c.color}::text,
            ${c.marca}::text, ${c.costo}::decimal, ${c.margen}::decimal,
            ${c.precioEfectivo}::decimal, ${c.precioLista}::decimal, ${c.unidades}::int,
            ${c.activo}::boolean, ${c.texto}::text)`,
        ),
      )
      await prisma.$executeRaw`
        UPDATE "Producto" p
           SET "orden" = v.orden,
               "abreGrupo" = v.abre_grupo,
               "subcategoria" = v.subcategoria,
               "subdivision" = v.subdivision,
               "nombre" = v.nombre,
               "medida" = v.medida,
               "color" = v.color,
               "marca" = v.marca,
               "costo" = v.costo,
               "margenPct" = v.margen,
               "precioEfectivo" = v.efectivo,
               "precioLista" = v.lista,
               "unidadesPorPrecio" = v.unidades,
               "activo" = v.activo,
               "textoBusqueda" = v.texto
          FROM (VALUES ${valores})
            AS v(id, orden, abre_grupo, subcategoria, subdivision, nombre, medida, color, marca,
                 costo, margen, efectivo, lista, unidades, activo, texto)
         WHERE p.id = v.id
      `
      console.log(`   ${Math.min(i + LOTE, cambios.length)}/${cambios.length}`)
    }

    // ── El bulto y el kilo ──
    //
    // Viven en `PrecioPorCantidad`, una fila por cantidad. El Excel trae el
    // de efectivo, que es el que se canta; el de lista sale con el mismo
    // recargo que el resto del catálogo. Vaciar la celda borra ese precio.
    const conLista = (efectivo: string) => ({
      precioEfectivo: efectivo,
      precioLista: Dinero.desde(efectivo)
        .multiplicarPor(RECARGO_DE_LISTA)
        .redondearAPrecio()
        .aString(),
    })
    let otros = 0
    for (const c of cambios) {
      if (c.que.includes('precioBulto') || c.que.includes('unidadesBulto')) {
        otros++
        if (c.precioBulto === null || c.unidadesBulto === null || c.unidadesBulto <= 0) {
          if (c.idBulto !== null)
            await prisma.precioPorCantidad.delete({ where: { id: c.idBulto } })
        } else if (c.idBulto !== null) {
          await prisma.precioPorCantidad.update({
            where: { id: c.idBulto },
            data: { cantidad: c.unidadesBulto, ...conLista(c.precioBulto) },
          })
        } else {
          await prisma.precioPorCantidad.create({
            data: {
              productoId: c.id,
              unidad: 'UN',
              cantidad: c.unidadesBulto,
              ...conLista(c.precioBulto),
            },
          })
        }
      }
      if (c.que.includes('precioKilo')) {
        otros++
        if (c.precioKilo === null) {
          if (c.idKilo !== null) await prisma.precioPorCantidad.delete({ where: { id: c.idKilo } })
        } else if (c.idKilo !== null) {
          await prisma.precioPorCantidad.update({
            where: { id: c.idKilo },
            data: conLista(c.precioKilo),
          })
        } else {
          await prisma.precioPorCantidad.create({
            data: { productoId: c.id, unidad: 'KG', cantidad: 1, ...conLista(c.precioKilo) },
          })
        }
      }
    }
    if (otros > 0) console.log(`   precios por bulto o por kilo: ${otros}`)

    // Lo que sale de las medidas cerradas que cambiaron: si se subió el
    // costo del rollo, el metro sube con él.
    const derivados = await propagarCostos(
      {
        productos: cambios.filter((c) => c.que.includes('costo')).map((c) => c.id),
        cantidades: [],
      },
      null,
      { repo: crearRepoCostosDerivados(prisma) },
    )
    if (derivados.length > 0) {
      console.log(`   recalculados por su medida cerrada: ${derivados.length}`)
    }
    console.log('\nListo.\n')
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

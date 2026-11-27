import 'dotenv/config'
import ExcelJS from 'exceljs'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../generated/prisma/client'

/**
 * Baja la lista entera a un Excel para corregirla a mano.
 *
 *   pnpm exportar:lista                 -> docs/lista.xlsx
 *   pnpm exportar:lista "<ruta.xlsx>"   -> donde se le diga
 *
 * Tocar la lista de a un producto por pantalla sirve para un arreglo suelto.
 * Para una pasada en serio —acomodar categorías, corregir nombres, poner
 * colores— el Excel gana por lejos: se ve todo junto, se arrastra, se ordena
 * y se copia. Esto lo baja tal como se ve, y `pnpm importar:lista` lo sube.
 *
 * Qué conviene saber antes de editarlo:
 *
 *  - **El código no se toca.** Es con lo que se vuelven a encontrar los
 *    productos al subir, y además es la identidad: lo usan la búsqueda, el
 *    carrito y cada venta vieja. Va bloqueado y en gris.
 *  - **El orden de las filas manda.** Mover una fila mueve el artículo en la
 *    lista. Para correr una categoría entera, se mueven sus filas.
 *  - **El margen manda sobre el precio.** Cambiando el margen, el precio se
 *    recalcula al subir. Si se quiere un precio puntual que no siga la
 *    cuenta, se cambia el precio y se deja el margen como está.
 *  - **El color se pinta**, con el balde. Es el color con el que se pinta
 *    la fila entera en la lista. Vacío es sin pintar.
 *  - **La fila en blanco separa un grupo del siguiente**, igual que en la
 *    planilla de papel: entre los discos Patrol amarillos y los azules hay
 *    una vacía y nada más. Agregar una separa; borrarla junta los dos
 *    grupos. No lleva código ni nada escrito.
 */

const SALIDA_POR_DEFECTO = 'docs/lista.xlsx'

/** Las columnas, en el orden en que se leen. */
const COLUMNAS = [
  { clave: 'codigo', titulo: 'CÓDIGO', ancho: 9, bloqueada: true },
  { clave: 'categoria', titulo: 'CATEGORÍA', ancho: 30 },
  { clave: 'subcategoria', titulo: 'SUBCATEGORÍA', ancho: 26 },
  { clave: 'nombre', titulo: 'PRODUCTO', ancho: 46 },
  { clave: 'medida', titulo: 'MEDIDA', ancho: 14 },
  { clave: 'color', titulo: 'COLOR', ancho: 12 },
  { clave: 'marca', titulo: 'MARCA', ancho: 14 },
  { clave: 'proveedor', titulo: 'PROVEEDOR', ancho: 18, bloqueada: true },
  { clave: 'codigoProveedor', titulo: 'CÓD. PROV.', ancho: 12 },
  { clave: 'costo', titulo: 'COSTO', ancho: 12 },
  { clave: 'margen', titulo: '% GANANCIA', ancho: 11 },
  { clave: 'precioEfectivo', titulo: 'EFECTIVO', ancho: 13, bloqueada: true },
  { clave: 'precioLista', titulo: 'LISTA', ancho: 13, bloqueada: true },
  { clave: 'unidades', titulo: 'X UNID.', ancho: 8 },
  { clave: 'precioBulto', titulo: 'EFECTIVO BULTO', ancho: 13 },
  { clave: 'unidadesBulto', titulo: 'X BULTO', ancho: 8 },
  { clave: 'precioKilo', titulo: 'EFECTIVO X KG', ancho: 13 },
  { clave: 'stock', titulo: 'STOCK', ancho: 8 },
  { clave: 'activo', titulo: 'ACTIVO', ancho: 8 },
] as const

function crearPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  const adapter = /neon\.tech/.test(url)
    ? new PrismaNeon({ connectionString: url })
    : new PrismaPg({ connectionString: url })
  return new PrismaClient({ adapter })
}

async function main() {
  const ruta = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? SALIDA_POR_DEFECTO
  const prisma = crearPrisma()

  try {
    const productos = await prisma.producto.findMany({
      where: { eliminadoEn: null },
      orderBy: { orden: 'asc' },
      select: {
        codigoInterno: true,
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
        otrosPrecios: { select: { cantidad: true, unidad: true, precioEfectivo: true } },
        costoDivisor: true,
        costoDesde: { select: { codigoInterno: true, nombre: true } },
        costoDesdePrecio: { select: { cantidad: true, presentacion: true } },
        stock: true,
        activo: true,
        abreGrupo: true,
        proveedores: {
          where: { esPrincipal: true },
          select: { codigoProveedor: true, proveedor: { select: { nombre: true } } },
          take: 1,
        },
      },
    })

    const libro = new ExcelJS.Workbook()
    libro.creator = 'Mi Ferretería'
    libro.created = new Date()
    const hoja = libro.addWorksheet('LISTA', {
      views: [{ state: 'frozen', ySplit: 1 }],
    })

    hoja.columns = COLUMNAS.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }))

    const encabezado = hoja.getRow(1)
    encabezado.font = { bold: true, size: 11 }
    encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
    encabezado.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } }
    encabezado.alignment = { vertical: 'middle' }
    encabezado.height = 22

    let primera = true
    for (const p of productos) {
      // El color va PINTADO en la celda, no escrito: ver más abajo.
      const color = p.color ?? ''

      // El renglón en blanco que separa este grupo del de arriba. Va antes
      // del artículo y sin nada adentro: al subir, lo que lo marca es que no
      // tiene código.
      //
      // Arriba del primero no va ninguno: no hay nada de lo que separarlo, y
      // una fila en blanco pegada al encabezado se lee como un error.
      if (p.abreGrupo && !primera) hoja.addRow({})
      primera = false

      // De los otros precios entran dos: el bulto --el más grande de los que
      // se cuentan-- y el kilo. Es lo que tiene la tornillería y la bulonería.
      const bulto =
        p.otrosPrecios
          .filter((o) => o.unidad === 'UN')
          .sort((a, b) => Number(b.cantidad) - Number(a.cantidad))[0] ?? null
      const kilo = p.otrosPrecios.find((o) => o.unidad === 'KG' && Number(o.cantidad) === 1) ?? null

      const fila = hoja.addRow({
        codigo: p.codigoInterno,
        categoria: p.subcategoria ?? '',
        subcategoria: p.subdivision ?? '',
        nombre: p.nombre,
        medida: p.medida ?? '',
        color,
        marca: p.marca ?? '',
        proveedor: p.proveedores[0]?.proveedor.nombre ?? '',
        codigoProveedor: p.proveedores[0]?.codigoProveedor ?? '',
        costo: Number(p.costo),
        margen: p.margenPct === null ? '' : Number(p.margenPct),
        precioEfectivo: Number(p.precioEfectivo),
        precioLista: Number(p.precioLista),
        unidades: p.unidadesPorPrecio ?? '',
        precioBulto: bulto === null ? '' : Number(bulto.precioEfectivo),
        unidadesBulto: bulto === null ? '' : Number(bulto.cantidad),
        precioKilo: kilo === null ? '' : Number(kilo.precioEfectivo),
        stock: Number(p.stock),
        activo: p.activo ? 'SI' : 'NO',
      })

      // El costo que sale de la medida cerrada va en rojo, como en la
      // planilla: no se toca acá, se toca el del rollo o la caja. Al subir
      // el archivo, ese costo no se toma.
      const saleDe =
        p.costoDivisor === null
          ? null
          : p.costoDesde
            ? `${p.costoDesde.codigoInterno} ${p.costoDesde.nombre}`
            : p.costoDesdePrecio
              ? `su ${p.costoDesdePrecio.presentacion ?? 'bulto'} ×${p.costoDesdePrecio.cantidad.toString()}`
              : null
      if (saleDe !== null) {
        const celda = fila.getCell('costo')
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } }
        celda.note = `Sale de ${saleDe} ÷ ${p.costoDivisor!.toString().replace('.', ',')}. No se toca acá: se cambia la medida cerrada.`
      }
    }

    // ── Cómo se lee ──
    const plata = '#,##0.00'
    for (const clave of [
      'costo',
      'precioEfectivo',
      'precioLista',
      'precioBulto',
      'precioKilo',
    ] as const) {
      hoja.getColumn(clave).numFmt = plata
    }
    hoja.getColumn('margen').numFmt = '0.##'

    // Lo que no se puede tocar, en gris: el código es la identidad, y los dos
    // precios salen del costo y del margen, así que editarlos acá sería
    // escribir un número que el próximo recálculo pisa.
    for (const c of COLUMNAS) {
      if (!('bloqueada' in c && c.bloqueada)) continue
      const col = hoja.getColumn(c.clave)
      col.font = { color: { argb: 'FF6B7280' } }
    }

    // La columna COLOR sale PINTADA, no escrita.
    //
    // Pintar una celda es un clic con el balde; escribir "#ffff00" son siete
    // caracteres que además nadie sabe de memoria. Al subir se lee el
    // relleno, así que el viaje de ida y vuelta es el mismo gesto que hace
    // la planilla original.
    //
    // La celda se pinta con el color CRUDO, el de la planilla, y no con el
    // aclarado que se ve en la lista: lo que se guarda es el crudo, y si
    // bajara aclarado, subir sin tocar nada lo aclararía otra vez.
    hoja.getColumn('color').eachCell({ includeEmpty: false }, (celda, fila) => {
      if (fila === 1) return
      const hex = String(celda.value ?? '')
      if (!/^#[0-9a-f]{6}$/i.test(hex)) return

      celda.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: `FF${hex.slice(1).toUpperCase()}` },
      }
      // El hexadecimal se deja escrito abajo del relleno, en letra chica:
      // pintada y sin texto, la celda no se puede buscar con Ctrl+B ni leer
      // impresa en blanco y negro.
      celda.font = { size: 7, color: { argb: 'FF6B7280' } }
    })

    hoja.getColumn('activo').eachCell({ includeEmpty: false }, (celda, fila) => {
      if (fila === 1) return
      celda.dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: ['"SI,NO"'],
        showErrorMessage: true,
      }
    })

    hoja.autoFilter = { from: 'A1', to: { row: 1, column: COLUMNAS.length } }

    await mkdir(dirname(ruta), { recursive: true })
    await libro.xlsx.writeFile(ruta)

    console.log(`\n${productos.length} artículos -> ${ruta}`)
    console.log(`
Cómo editarlo:
  - El CÓDIGO no se toca: es con lo que se vuelven a encontrar los productos.
  - El ORDEN DE LAS FILAS manda. Mover una fila mueve el artículo en la lista;
    para correr una categoría entera, se mueven todas sus filas.
  - El % GANANCIA manda sobre el precio: cambiándolo, el precio se recalcula
    al subir. EFECTIVO y LISTA van en gris porque salen de esa cuenta.
  - El COLOR se PINTA con el balde, y es el color de TODA la fila en la
    lista. Vacío y sin pintar, la fila queda sin color.
  - La FILA EN BLANCO separa un grupo del siguiente, como en la lista de
    papel. Agregar una separa; borrarla junta los dos grupos.

Cuando esté listo:  pnpm importar:lista "${ruta}"
`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})

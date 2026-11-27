import fs from 'node:fs'
import path from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../generated/prisma/client'

/**
 * Copia el catálogo de la base local a la de producción.
 *
 *   pnpm prod catalogo:copiar --confirmo                -> muestra, no escribe
 *   pnpm prod catalogo:copiar -- --aplicar --confirmo   -> copia
 *
 * Existe para el deploy en el que el catálogo se curó entero en local --
 * proveedores, categorías, cajas, costos vinculados, retoques a mano-- y
 * producción todavía no se usaba. Parte de eso salió de scripts y parte de
 * ediciones hechas en la pantalla, que ningún script puede repetir: la única
 * forma de llevar todo es copiarlo.
 *
 * **Qué copia:** artículos, proveedores y su vínculo, otros precios,
 * categorías, reglas de precio e historial de precios.
 *
 * **Qué NO copia, y por qué:**
 *  - Los usuarios y las sesiones: producción tiene los suyos, con su
 *    contraseña. El historial se le atribuye al usuario de producción que
 *    tenga el mismo nombre.
 *  - Las ventas, los movimientos de stock y los faltantes: en local son de
 *    prueba. Los de producción también se borran (lo decidió el dueño: eran
 *    tres ventas de prueba y cuatro faltantes).
 *  - El stock y la popularidad: en local tienen los números de las pruebas.
 *    En producción arrancan en cero hasta que se cuente y se venda de verdad.
 *
 * **Frenos:** el origen tiene que ser la base local (se lee del `.env`, no del
 * entorno, que `pnpm prod` apunta a producción); antes de escribir se guarda
 * una copia de seguridad de producción en `respaldos/`; y todo va en una sola
 * transacción: o queda copiado entero, o producción queda como estaba.
 */

const aplicar = process.argv.includes('--aplicar')

function urlLocal(): string {
  const env = fs.readFileSync(path.resolve(import.meta.dirname, '../.env'), 'utf8')
  const m = /^\s*DATABASE_URL\s*=\s*(.+)$/m.exec(env)
  const url = m?.[1]?.trim().replace(/^["']|["']$/g, '')
  if (!url) throw new Error('No está DATABASE_URL en el .env')
  if (!/localhost|127\.0\.0\.1/.test(url)) {
    throw new Error('El origen tiene que ser la base local, y el .env apunta a otro lado.')
  }
  return url
}

const destinoUrl = process.env.DATABASE_URL
if (!destinoUrl || !/neon\.tech/.test(destinoUrl)) {
  throw new Error('El destino tiene que ser producción: correlo con `pnpm prod catalogo:copiar`.')
}

const origen = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlLocal() }) })
const destino = new PrismaClient({ adapter: new PrismaNeon({ connectionString: destinoUrl }) })

/** En tandas: una sola inserción de siete mil filas es un mensaje enorme. */
const TANDA = 500

async function enTandas<T>(filas: T[], insertar: (tanda: T[]) => Promise<unknown>) {
  for (let i = 0; i < filas.length; i += TANDA) await insertar(filas.slice(i, i + TANDA))
}

/** El JSON de una fila: BigInt y Decimal pasan a texto, como en el resto del sistema. */
const comoTexto = (_clave: string, valor: unknown) =>
  typeof valor === 'bigint' ? valor.toString() : valor

try {
  // ── Lo que hay en cada lado ──
  // De a una: la base local de desarrollo no aguanta varias lecturas grandes
  // a la vez (se cae la conexión).
  const productos = await origen.producto.findMany({ orderBy: { orden: 'asc' } })
  const proveedores = await origen.proveedor.findMany()
  const vinculos = await origen.productoProveedor.findMany()
  const otrosPrecios = await origen.precioPorCantidad.findMany()
  const categorias = await origen.categoria.findMany()
  const reglas = await origen.reglaPrecio.findMany()
  // Sin las dos entradas de la prueba con la caja del 810: documentan un +10%
  // y su vuelta atrás que no le pasaron a ningún precio de verdad.
  const historial = await origen.historialPrecio.findMany({
    where: { motivo: { not: 'COSTO_DERIVADO' } },
  })
  const usuariosLocales = await origen.usuario.findMany({ select: { id: true, usuario: true } })
  const usuariosDeProduccion = await destino.usuario.findMany({
    select: { id: true, usuario: true },
  })
  const porNombre = new Map(usuariosDeProduccion.map((u) => [u.usuario, u.id]))
  const usuarioEnProduccion = new Map(
    usuariosLocales.map((u) => [u.id, porNombre.get(u.usuario) ?? null]),
  )

  const [enProduccion] = await destino.$queryRaw<
    { productos: number; ventas: number; faltantes: number; usuarios: number }[]
  >`
    SELECT (SELECT COUNT(*) FROM "Producto")::int AS productos,
           (SELECT COUNT(*) FROM "Venta")::int AS ventas,
           (SELECT COUNT(*) FROM "Faltante")::int AS faltantes,
           (SELECT COUNT(*) FROM "Usuario")::int AS usuarios`

  console.log('\nSe copia de la base local:')
  console.log(`  artículos:            ${productos.length}`)
  console.log(`  proveedores:          ${proveedores.length}  (${vinculos.length} vínculos)`)
  console.log(`  otros precios:        ${otrosPrecios.length}`)
  console.log(`  categorías y reglas:  ${categorias.length} y ${reglas.length}`)
  console.log(`  historial de precios: ${historial.length}`)
  console.log('\nEn producción se reemplaza:')
  console.log(`  artículos:            ${enProduccion!.productos}`)
  console.log(`  ventas que se borran: ${enProduccion!.ventas}`)
  console.log(`  faltantes que se borran: ${enProduccion!.faltantes}`)
  console.log(`  usuarios que quedan:  ${enProduccion!.usuarios}`)
  for (const u of usuariosLocales) {
    const id = usuarioEnProduccion.get(u.id)
    console.log(
      `  el historial de "${u.usuario}" queda a nombre de ${id ? 'su usuario en producción' : 'nadie'}`,
    )
  }

  if (!aplicar) {
    console.log('\nNo se escribió nada. Con --aplicar se copia.\n')
    process.exit(0)
  }

  // ── Copia de seguridad de producción, antes de tocar nada ──
  const respaldo: Record<string, unknown[]> = {}
  for (const tabla of await destino.$queryRaw<{ tabla: string }[]>`
    SELECT tablename::text AS tabla FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`) {
    respaldo[tabla.tabla] = await destino.$queryRawUnsafe(`SELECT * FROM "${tabla.tabla}"`)
  }
  const carpeta = path.resolve(import.meta.dirname, '../respaldos')
  fs.mkdirSync(carpeta, { recursive: true })
  const archivo = path.join(
    carpeta,
    `produccion-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`,
  )
  fs.writeFileSync(archivo, JSON.stringify(respaldo, comoTexto))
  console.log(`\nCopia de seguridad de producción: ${path.relative(process.cwd(), archivo)}`)

  // ── La copia, de una ──
  await destino.$transaction(
    async (tx) => {
      // Sin CASCADE a propósito: si alguna tabla que apunta a estas quedara
      // afuera de la lista, el TRUNCATE falla en vez de vaciarla sin avisar.
      await tx.$executeRawUnsafe(`
        TRUNCATE TABLE "ItemVenta", "PagoVenta", "MovimientoCuentaCorriente",
          "MovimientoStock", "Venta", "Faltante", "HistorialPrecio", "FilaImportacion",
          "Importacion", "MapeoImportProveedor", "PrecioPorCantidad", "ProductoProveedor",
          "ReglaPrecio", "Producto", "Proveedor", "Categoria"
        RESTART IDENTITY`)

      await tx.categoria.createMany({ data: categorias })
      await tx.proveedor.createMany({ data: proveedores })

      // Los artículos primero sin lo que apunta a otras filas que todavía no
      // están: la regla de precio, la medida cerrada. Se completan después.
      await enTandas(productos, (tanda) =>
        tx.producto.createMany({
          data: tanda.map((p) => ({
            ...p,
            reglaPrecioId: null,
            costoDesdeId: null,
            costoDesdePrecioId: null,
            stock: 0,
            stockMinimo: 0,
            popularidad: 0,
          })),
        }),
      )
      await enTandas(vinculos, (tanda) => tx.productoProveedor.createMany({ data: tanda }))
      await enTandas(otrosPrecios, (tanda) => tx.precioPorCantidad.createMany({ data: tanda }))
      await tx.reglaPrecio.createMany({ data: reglas })

      for (const p of productos) {
        if (p.reglaPrecioId === null && p.costoDesdeId === null && p.costoDesdePrecioId === null) {
          continue
        }
        await tx.producto.update({
          where: { id: p.id },
          data: {
            reglaPrecioId: p.reglaPrecioId,
            costoDesdeId: p.costoDesdeId,
            costoDesdePrecioId: p.costoDesdePrecioId,
          },
        })
      }

      await enTandas(historial, (tanda) =>
        tx.historialPrecio.createMany({
          data: tanda.map((h) => ({
            ...h,
            usuarioId: h.usuarioId === null ? null : (usuarioEnProduccion.get(h.usuarioId) ?? null),
          })),
        }),
      )
    },
    { maxWait: 30_000, timeout: 900_000 },
  )

  // ── Que haya quedado lo mismo ──
  const [copiado] = await destino.$queryRaw<
    { productos: number; vinculos: number; otros: number; derivados: number; usuarios: number }[]
  >`
    SELECT (SELECT COUNT(*) FROM "Producto")::int AS productos,
           (SELECT COUNT(*) FROM "ProductoProveedor")::int AS vinculos,
           (SELECT COUNT(*) FROM "PrecioPorCantidad")::int AS otros,
           (SELECT COUNT(*) FROM "Producto" WHERE "costoDivisor" IS NOT NULL)::int AS derivados,
           (SELECT COUNT(*) FROM "Usuario")::int AS usuarios`
  const esperado = {
    productos: productos.length,
    vinculos: vinculos.length,
    otros: otrosPrecios.length,
    derivados: productos.filter((p) => p.costoDivisor !== null).length,
    usuarios: enProduccion!.usuarios,
  }
  console.log('\nQuedó en producción:')
  for (const [clave, valor] of Object.entries(esperado)) {
    const hay = copiado![clave as keyof typeof esperado]
    console.log(`  ${hay === valor ? 'ok' : '!!'} ${clave.padEnd(10)} ${hay} (esperado ${valor})`)
  }
  console.log('')
} finally {
  await origen.$disconnect()
  await destino.$disconnect()
}

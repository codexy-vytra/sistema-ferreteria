import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../generated/prisma/client'

/**
 * Chequeo de lectura contra producción, después de un despliegue.
 *
 *   pnpm prod verificar:produccion --confirmo
 *
 * No escribe nada. Responde las preguntas que el navegador no puede
 * responder sin iniciar sesión: si los datos quedaron como tenían que
 * quedar y si las tablas nuevas están donde van.
 */

const db = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env['DATABASE_URL']! }),
})

try {
  const [productos, proveedores, faltantes, conMedida, conSubcat] = await Promise.all([
    db.producto.count(),
    db.proveedor.count(),
    db.faltante.count(),
    db.producto.count({ where: { medida: { not: null } } }),
    db.producto.count({ where: { subcategoria: { not: null } } }),
  ])

  console.log('\nCatálogo')
  console.log(`  productos:            ${productos}`)
  console.log(`  con medida:           ${conMedida}`)
  console.log(`  con subcategoría:     ${conSubcat}`)
  console.log(`  proveedores:          ${proveedores}`)
  console.log(`  faltantes anotados:   ${faltantes}`)

  // Nombres que estaban partidos y tienen que haber quedado enteros.
  const esperados = ['ANAFE', 'TORNILLO', 'RECAMBIO', 'CALENTADOR', 'HORNALLA', 'PILETA']
  console.log('\nPalabras que estaban partidas')
  for (const palabra of esperados) {
    const enteras = await db.producto.count({ where: { nombre: { contains: palabra } } })
    // La forma partida se busca con la primera letra separada del resto.
    const partidas = await db.producto.count({
      where: { nombre: { contains: `${palabra.slice(0, 2)} ${palabra.slice(2)}` } },
    })
    const marca = partidas === 0 ? 'ok ' : '!! '
    console.log(
      `  ${marca}${palabra.padEnd(12)} enteras ${String(enteras).padStart(4)}   partidas ${partidas}`,
    )
  }

  const muestra = await db.producto.findMany({
    where: { codigoInterno: { in: ['1', '2', '6', '7', '9'] } },
    select: { codigoInterno: true, nombre: true },
    orderBy: { codigoInterno: 'asc' },
  })
  console.log('\nMuestra')
  for (const p of muestra) console.log(`  ${p.codigoInterno.padStart(3)}  ${p.nombre}`)

  // ── Migraciones: cuáles tiene la base y cuáles le faltan ──
  //
  // Por SQL y no por el cliente: con migraciones pendientes, el cliente
  // generado desde el esquema nuevo pide columnas que la base todavía no
  // tiene, y la verificación se caería justo cuando más hace falta.
  const aplicadas = await db.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM _prisma_migrations
     WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
     ORDER BY migration_name`
  const enLaBase = new Set(aplicadas.map((m) => m.migration_name))
  const enElCodigo = fs
    .readdirSync(path.resolve(import.meta.dirname, '../prisma/migrations'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
  const pendientes = enElCodigo.filter((m) => !enLaBase.has(m))
  console.log('\nMigraciones')
  console.log(`  aplicadas:            ${enLaBase.size}`)
  console.log(`  pendientes:           ${pendientes.length}`)
  for (const m of pendientes) console.log(`    ${m}`)

  // ── Uso: si la base ya tiene movimiento propio ──
  const [uso] = await db.$queryRaw<
    {
      ventas: number
      ultima_venta: Date | null
      faltantes: number
      movimientos: number
      usuarios: number
      vigentes: number
      proveedores_activos: number
    }[]
  >`
    SELECT (SELECT COUNT(*) FROM "Venta")::int AS ventas,
           (SELECT MAX("fecha") FROM "Venta") AS ultima_venta,
           (SELECT COUNT(*) FROM "Faltante")::int AS faltantes,
           (SELECT COUNT(*) FROM "MovimientoStock")::int AS movimientos,
           (SELECT COUNT(*) FROM "Usuario")::int AS usuarios,
           (SELECT COUNT(*) FROM "Producto" WHERE "eliminadoEn" IS NULL)::int AS vigentes,
           (SELECT COUNT(*) FROM "Proveedor" WHERE "activo")::int AS proveedores_activos`
  const ultima = uso!.ultima_venta
    ? `  (la última: ${uso!.ultima_venta.toISOString().slice(0, 16)})`
    : ''
  console.log('\nUso')
  console.log(`  productos vigentes:   ${uso!.vigentes}`)
  console.log(`  proveedores activos:  ${uso!.proveedores_activos}`)
  console.log(`  usuarios:             ${uso!.usuarios}`)
  console.log(`  ventas:               ${uso!.ventas}${ultima}`)
  console.log(`  faltantes:            ${uso!.faltantes}`)
  console.log(`  movimientos de stock: ${uso!.movimientos}`)

  // Los cambios de precio hechos en la base, por día y motivo: lo que se
  // perdería si se la pisara con otra.
  const cambios = await db.$queryRaw<{ dia: string; motivo: string; cuantos: number }[]>`
    SELECT to_char("creadoEn", 'YYYY-MM-DD') AS dia, "motivo", COUNT(*)::int AS cuantos
      FROM "HistorialPrecio"
     GROUP BY 1, 2 ORDER BY 1 DESC LIMIT 12`
  console.log('\nCambios de precio recientes')
  for (const c of cambios) console.log(`  ${c.dia}  ${c.motivo.padEnd(22)} ${c.cuantos}`)
  console.log()
} finally {
  await db.$disconnect()
}

import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../generated/prisma/client'
import { recalcularPrecios } from '../src/modules/precios/application/recalcular-precios'
import { crearRepoPrecios } from '../src/modules/precios/infrastructure/precios.prisma.repo'

/**
 * Recalcula el precio de efectivo de todo el catalogo con la regla vigente.
 *
 *   pnpm precios:recalcular
 *
 * Se corre despues de cambiar la regla de precios o de importar costos nuevos.
 */
const url = process.env['DIRECT_DATABASE_URL'] ?? process.env['DATABASE_URL']
if (!url) throw new Error('Falta DATABASE_URL')

const prisma = new PrismaClient({
  adapter: url.includes('neon.tech')
    ? new PrismaNeon({ connectionString: url })
    : new PrismaPg({ connectionString: url }),
})

const destino = url.includes('neon.tech') ? 'PRODUCCION (Neon)' : 'desarrollo (local)'
console.log(`Recalculando precios en ${destino}...`)

try {
  const r = await recalcularPrecios(crearRepoPrecios(prisma), {
    alAvanzar: (n) => process.stdout.write(`\r  ${n} productos revisados`),
  })
  console.log(`
  revisados              ${r.revisados}
  actualizados           ${r.actualizados}
  sin cambio             ${r.sinCambio}
  omitidos (precio manual) ${r.omitidosPorSerManuales}`)
} finally {
  await prisma.$disconnect()
}

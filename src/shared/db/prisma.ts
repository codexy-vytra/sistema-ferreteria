import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '@prisma-cliente'

/**
 * Cliente de Prisma.
 *
 * Prisma 7 usa el query compiler, así que SIEMPRE hace falta un driver adapter.
 * Se elige uno según a dónde apunte la conexión:
 *
 *  - Neon (producción): `PrismaNeon`, que usa el pool por WEBSOCKET del driver
 *    serverless. Es obligatorio que sea el de WebSocket y no el HTTP: el driver
 *    HTTP no soporta transacciones interactivas, y el descuento de stock de una
 *    venta es exactamente eso. Si esto estuviera mal, el sistema funcionaría en
 *    desarrollo y fallaría recién con las tres cajas vendiendo a la vez.
 *
 *  - Postgres estándar (desarrollo local con `pnpm db:dev`, y los tests de
 *    integración): `PrismaPg` sobre node-postgres.
 *
 * La detección es por host para que no haya que acordarse de setear una variable
 * más, pero se puede forzar con DB_DRIVER=neon|pg.
 */

type DriverBase = 'neon' | 'pg'

function resolverDriver(url: string): DriverBase {
  const forzado = process.env['DB_DRIVER']
  if (forzado === 'neon' || forzado === 'pg') return forzado
  return url.includes('neon.tech') ? 'neon' : 'pg'
}

function crearCliente(): PrismaClient {
  const url = process.env['DATABASE_URL']
  if (!url) {
    throw new Error(
      'Falta DATABASE_URL. Copiá .env.example a .env, o levantá la base local con `pnpm db:dev`.',
    )
  }

  const driver = resolverDriver(url)

  const adapter =
    driver === 'neon'
      ? new PrismaNeon({ connectionString: url })
      : new PrismaPg({ connectionString: url })

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })
}

// En desarrollo, Next recarga los módulos en cada cambio. Sin este singleton se
// abriría un pool nuevo por recarga hasta agotar las conexiones de la base.
const global_ = globalThis as unknown as { prisma?: PrismaClient }

function obtenerCliente(): PrismaClient {
  if (!global_.prisma) {
    const cliente = crearCliente()
    // En producción no se guarda en el global: cada instancia de función tiene
    // su propio módulo y no hay recargas en caliente de las que protegerse.
    if (process.env.NODE_ENV !== 'production') global_.prisma = cliente
    else return (clienteProduccion ??= cliente)
  }
  return global_.prisma
}

let clienteProduccion: PrismaClient | undefined

/**
 * El cliente se crea en el PRIMER USO, no al importar el módulo.
 *
 * Con la creación en el import, `next build` fallaba: Next importa cada ruta
 * para recolectar su configuración, y ahí todavía no hay DATABASE_URL (en un
 * preview, por ejemplo). El build se caía con "Falta DATABASE_URL" aunque
 * ninguna de esas rutas se ejecutara.
 *
 * Con el proxy, importar es gratis y el error aparece recién cuando alguien
 * intenta consultar de verdad, que es cuando de verdad falta la configuración.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_destino, propiedad, receptor) {
    const valor = Reflect.get(obtenerCliente(), propiedad, receptor) as unknown
    return typeof valor === 'function' ? valor.bind(obtenerCliente()) : valor
  },
})

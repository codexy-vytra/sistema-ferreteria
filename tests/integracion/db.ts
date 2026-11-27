import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma-cliente'

/**
 * Cliente de Prisma para los tests de integración.
 *
 * Apunta a un Postgres real, no a un mock: los invariantes que importan acá
 * —atomicidad, restricciones UNIQUE, triggers, CHECK constraints— viven en el
 * motor, así que un doble de prueba no probaría nada.
 *
 * Usa una base APARTE, nunca la de desarrollo. Los tests vacían las tablas
 * entre casos, y apuntarlos a la base de trabajo borraría el catálogo en cada
 * corrida. Para que eso no pueda pasar por descuido, acá se exige
 * TEST_DATABASE_URL y se rechaza que coincida con DATABASE_URL.
 */

const url = process.env['TEST_DATABASE_URL']

if (!url) {
  throw new Error(
    'Falta TEST_DATABASE_URL.\n' +
      'Los tests de integración vacían las tablas, así que corren contra una base aparte.\n' +
      'Levantá la base local con `pnpm db:dev:bg` y copiá TEST_DATABASE_URL de .env.example.',
  )
}

/**
 * La comparación es por host y PUERTO, no por la cadena entera ni por el nombre
 * de la base.
 *
 * El Postgres local que levanta `prisma dev` ignora el nombre de base: dos
 * conexiones a "template1" y a "ferreteria_test" en el mismo puerto caen en el
 * mismo almacén, y ambas responden `current_database() = template1`. Creer que
 * se aísla por nombre cuesta el catálogo entero de desarrollo. El aislamiento
 * real es una segunda instancia en otro puerto (`pnpm db:dev:test`).
 */
function hostYPuerto(cadena: string): string | null {
  try {
    const u = new URL(cadena)
    return `${u.hostname}:${u.port}`
  } catch {
    return null
  }
}

const destinoTests = hostYPuerto(url)
const destinoDesarrollo = hostYPuerto(process.env['DATABASE_URL'] ?? '')

if (destinoTests !== null && destinoTests === destinoDesarrollo) {
  throw new Error(
    `TEST_DATABASE_URL apunta al mismo servidor que DATABASE_URL (${destinoTests}).\n` +
      'Los tests vacían las tablas, así que esto borraría el catálogo de desarrollo.\n' +
      'Levantá la instancia de tests aparte con `pnpm db:dev:test` y usá su puerto.',
  )
}

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }),
  log: ['error'],
})

/**
 * Vacía las tablas de negocio respetando las claves foráneas.
 * TRUNCATE ... CASCADE en una sola sentencia es bastante más rápido que borrar
 * tabla por tabla, y reinicia los correlativos de venta.
 */
export async function limpiarBase(): Promise<void> {
  await db.$executeRawUnsafe(`
    TRUNCATE TABLE
      "Auditoria", "Configuracion", "MapeoImportProveedor", "FilaImportacion",
      "Importacion", "MovimientoCuentaCorriente", "Cliente", "PagoVenta",
      "ItemVenta", "Venta", "MovimientoStock", "HistorialPrecio", "ReglaPrecio",
      "ProductoProveedor", "Producto", "Proveedor", "Categoria", "Sesion", "Usuario"
    RESTART IDENTITY CASCADE
  `)
}

export async function cerrarBase(): Promise<void> {
  await db.$disconnect()
}

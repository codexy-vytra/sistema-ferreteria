import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

/**
 * Aplica las migraciones a las DOS bases locales: la de desarrollo y la de
 * tests.
 *
 *   pnpm db:deploy:todo
 *
 * Existe porque olvidarse de la de tests no se nota al migrar: se nota después,
 * como veinte tests de integración en rojo que no tienen nada que ver con el
 * cambio que uno estaba haciendo. Es el tipo de error que cuesta media hora
 * cada vez y cero mantener resuelto.
 */

const prisma = path.join('node_modules', 'prisma', 'build', 'index.js')

function migrar(etiqueta: string, directa: string, sombra?: string) {
  console.log(`\n── ${etiqueta} ──`)
  execFileSync(process.execPath, [prisma, 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      DIRECT_DATABASE_URL: directa,
      ...(sombra ? { SHADOW_DATABASE_URL: sombra } : {}),
    },
  })
}

const desarrollo = process.env['DIRECT_DATABASE_URL'] ?? process.env['DATABASE_URL']
const tests = process.env['TEST_DATABASE_URL']

if (!desarrollo) throw new Error('Falta DATABASE_URL')
migrar('desarrollo', desarrollo)

if (!tests) {
  console.log('\nTEST_DATABASE_URL no está definida: se omite la base de tests.')
} else {
  // La base sombra vive en el puerto siguiente al de la instancia, que es como
  // las levanta `prisma dev`.
  const url = new URL(tests)
  const sombra = new URL(tests)
  sombra.port = String(Number(url.port) + 1)
  migrar('tests', tests, sombra.toString())
}

console.log('\nLas dos bases quedaron al día.\n')

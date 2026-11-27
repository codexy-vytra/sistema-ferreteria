import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

/**
 * Corre un comando del proyecto contra la base de PRODUCCIÓN.
 *
 *   pnpm prod db:deploy --confirmo
 *   pnpm prod unir:palabras -- --aplicar --confirmo
 *
 * Existe porque la alternativa era editar el `.env` a mano cada vez, y esa es
 * exactamente la maniobra con la que un día se corre contra producción algo
 * que iba a desarrollo. Acá las credenciales se leen de `.env.produccion`, se
 * usan para un solo comando y no quedan escritas en ningún lado.
 *
 * Tres frenos, en orden:
 *
 *  1. **Imprime a dónde va a escribir** —host y base, nunca la contraseña—
 *     antes de hacer nada.
 *  2. **Exige `--confirmo`.** Sin eso solo muestra el destino y termina.
 *  3. **Se niega si el destino no parece Neon**, que es donde vive producción.
 *     Si un día cambia el proveedor, se cambia acá a propósito y no por
 *     accidente.
 */

const ARCHIVO = '.env.produccion'

/** Comandos que se pueden correr así. Lo que no está en la lista, no corre. */
const PERMITIDOS = new Set([
  'db:deploy',
  'db:seed',
  'exportar:lista',
  'importar:lista',
  'precios:recalcular',
  'verificar:produccion',
  'catalogo:copiar',
])

function leerEnv(ruta: string): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const linea of fs.readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/.exec(linea)
    if (!m) continue
    vars[m[1]!] = m[2]!.trim().replace(/^["']|["']$/g, '')
  }
  return vars
}

/** El destino, sin la contraseña: es lo único que se imprime. */
function describir(cadena: string): string {
  try {
    const u = new URL(cadena)
    return `${u.hostname}${u.pathname}`
  } catch {
    return '(no se pudo leer la URL)'
  }
}

const argumentos = process.argv.slice(2)
const confirmado = argumentos.includes('--confirmo')
// pnpm agrega un `--` suelto al pasar argumentos; no es parte del comando.
const [comando, ...resto] = argumentos.filter((a) => a !== '--confirmo' && a !== '--')

if (!comando) {
  console.error('Falta el comando.\n  pnpm prod <comando> [--confirmo]')
  console.error(`  Permitidos: ${[...PERMITIDOS].join(', ')}`)
  process.exit(1)
}

if (!PERMITIDOS.has(comando)) {
  console.error(`"${comando}" no está en la lista de comandos que pueden correr contra producción.`)
  console.error(`  Permitidos: ${[...PERMITIDOS].join(', ')}`)
  process.exit(1)
}

const ruta = path.join(process.cwd(), ARCHIVO)
if (!fs.existsSync(ruta)) {
  console.error(
    `Falta ${ARCHIVO}. Es el archivo con las credenciales de producción y está fuera del repositorio.`,
  )
  process.exit(1)
}

const prod = leerEnv(ruta)
const url = prod['DATABASE_URL']

if (!url) {
  console.error(`${ARCHIVO} no tiene DATABASE_URL.`)
  process.exit(1)
}

// La directa es la que no pasa por el pooler: es la que sirve para DDL.
const directa = prod['DIRECT_DATABASE_URL'] ?? url

if (!url.includes('neon.tech')) {
  console.error(
    'El destino no parece ser Neon, que es donde vive producción. Revisá ' + ARCHIVO + '.',
  )
  process.exit(1)
}

console.log('\n┌─ PRODUCCIÓN ──────────────────────────────────────────')
console.log(`│  comando:  pnpm ${[comando, ...resto].join(' ')}`)
console.log(`│  base:     ${describir(url)}`)
console.log(`│  directa:  ${describir(directa)}`)
console.log('└───────────────────────────────────────────────────────\n')

if (!confirmado) {
  console.log('No se corrió nada. Agregá --confirmo si es lo que querés hacer.\n')
  process.exit(0)
}

// Las migraciones van por la conexión DIRECTA: el pooler de Neon no sirve
// para DDL. El resto usa la pooled, que es la que aguanta muchas consultas.
const porLaDirecta = comando === 'db:deploy'

// Con `shell: true` los argumentos los separa el shell, así que una ruta con
// espacios hay que entrecomillarla o llega partida en pedazos.
const entrecomillar = (a: string) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)

const resultado = spawnSync('pnpm', [comando, ...resto].map(entrecomillar), {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    DATABASE_URL: porLaDirecta ? directa : url,
    DIRECT_DATABASE_URL: directa,
    ...(prod['ADMIN_USUARIO'] ? { ADMIN_USUARIO: prod['ADMIN_USUARIO'] } : {}),
    ...(prod['ADMIN_PASSWORD'] ? { ADMIN_PASSWORD: prod['ADMIN_PASSWORD'] } : {}),
    ...(prod['ADMIN_NOMBRE'] ? { ADMIN_NOMBRE: prod['ADMIN_NOMBRE'] } : {}),
    // Que los scripts no vuelvan a leer el .env local y pisen lo de arriba.
    DOTENV_CONFIG_PATH: ruta,
  },
})

process.exit(resultado.status ?? 1)

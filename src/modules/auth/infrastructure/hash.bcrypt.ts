import bcrypt from 'bcryptjs'
import type { Hasher } from '../application/puertos'

/**
 * Hasheo de contraseñas con bcrypt.
 *
 * El costo 12 es deliberado: hace que verificar una contraseña tarde unos
 * 100 ms, lo cual es imperceptible al entrar una vez por turno y vuelve
 * impracticable probar contraseñas al azar.
 *
 * Solo puede usarse en el runtime de Node, nunca en el middleware (que corre
 * en Edge y no tiene las APIs que bcrypt necesita).
 */
const COSTO = 12

export const hasherBcrypt: Hasher = {
  verificar: (password, hash) => bcrypt.compare(password, hash),
  hashear: (password) => bcrypt.hash(password, COSTO),
}

import { jwtVerify, SignJWT } from 'jose'
import { ROLES, type SesionUsuario } from '@/modules/auth/contratos'
import type { Tokens } from '../application/puertos'

/**
 * Tokens de sesión con jose.
 *
 * Se usa jose y no otra librería porque funciona en el runtime Edge, que es
 * donde corre el middleware que protege las rutas.
 *
 * La sesión dura 12 horas: alcanza para un turno entero sin que nadie tenga
 * que volver a entrar en medio de la atención, y vence sola si alguien se deja
 * la sesión abierta en una PC del mostrador.
 */
export const DURACION_SESION = '12h'
export const NOMBRE_COOKIE = 'ferreteria_sesion'

function clave(): Uint8Array {
  const secreto = process.env['AUTH_SECRET']
  if (!secreto || secreto.length < 32) {
    throw new Error(
      'AUTH_SECRET falta o es demasiado corto (mínimo 32 caracteres). ' +
        'Generá uno con: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"',
    )
  }
  return new TextEncoder().encode(secreto)
}

export const tokensJose: Tokens = {
  async firmar(sesion) {
    return new SignJWT({ usuario: sesion.usuario, nombre: sesion.nombre, rol: sesion.rol })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(sesion.id)
      .setIssuedAt()
      .setExpirationTime(DURACION_SESION)
      .sign(clave())
  },

  async verificar(token) {
    try {
      const { payload } = await jwtVerify(token, clave())

      // El contenido del token se valida aunque esté firmado: la firma prueba
      // que lo emitimos nosotros, no que el formato siga siendo el de hoy. Un
      // token viejo, de antes de un cambio de forma, tiene que caducar y no
      // romper la aplicación.
      const { sub, usuario, nombre, rol } = payload as Record<string, unknown>
      if (typeof sub !== 'string' || typeof usuario !== 'string' || typeof nombre !== 'string') {
        return null
      }
      if (typeof rol !== 'string' || !ROLES.includes(rol as never)) return null

      return { id: sub, usuario, nombre, rol: rol as SesionUsuario['rol'] }
    } catch {
      // Firma inválida, token vencido o malformado: en todos los casos, sin sesión.
      return null
    }
  },
}

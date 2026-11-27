import { cookies } from 'next/headers'
import type { SesionUsuario } from '@/modules/auth/contratos'
import { NOMBRE_COOKIE, tokensJose } from './jwt.jose'

/**
 * Lee la sesión del usuario en el servidor.
 *
 * La usan las páginas y las rutas de API. El middleware ya bloquea el acceso
 * sin sesión, pero eso no alcanza: el middleware puede quedar mal configurado
 * y protege rutas, no datos. Cada lugar que devuelve información sensible
 * vuelve a preguntar quién es el usuario.
 */
export async function sesionActual(): Promise<SesionUsuario | null> {
  const token = (await cookies()).get(NOMBRE_COOKIE)?.value
  if (!token) return null
  return tokensJose.verificar(token)
}

/** Igual que `sesionActual`, pero falla si no hay nadie. Para rutas privadas. */
export async function exigirSesion(): Promise<SesionUsuario> {
  const sesion = await sesionActual()
  if (!sesion) throw new Error('No hay sesión iniciada')
  return sesion
}

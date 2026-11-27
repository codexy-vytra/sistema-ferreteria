import type { Credenciales, SesionUsuario } from '@/modules/auth/contratos'
import { CredencialesInvalidasError, UsuarioInactivoError } from '../domain/errores'
import type { Hasher, RepoUsuarios, Tokens } from './puertos'

/**
 * Caso de uso: iniciar sesión.
 *
 * Devuelve el token ya firmado. Quién lo guarda en una cookie es problema de
 * la capa de arriba: este caso de uso no sabe que existe HTTP.
 */
export async function iniciarSesion(
  credenciales: Credenciales,
  deps: { repo: RepoUsuarios; hasher: Hasher; tokens: Tokens },
): Promise<{ token: string; sesion: SesionUsuario }> {
  const usuario = await deps.repo.porNombreDeUsuario(credenciales.usuario)

  if (!usuario) {
    // Se verifica igual contra un hash de descarte aunque el usuario no exista.
    //
    // Sin esto, un usuario inexistente responde en 1 ms y uno real en 100 ms
    // (lo que tarda bcrypt), y esa diferencia alcanza para averiguar qué
    // usuarios existen probando de a uno.
    await deps.hasher.verificar(credenciales.password, HASH_DE_DESCARTE)
    throw new CredencialesInvalidasError()
  }

  const coincide = await deps.hasher.verificar(credenciales.password, usuario.passwordHash)
  if (!coincide) throw new CredencialesInvalidasError()

  // El chequeo de "activo" va DESPUÉS de validar la contraseña: si fuera antes,
  // el mensaje distinto revelaría que ese usuario existe.
  if (!usuario.activo) throw new UsuarioInactivoError()

  const sesion: SesionUsuario = {
    id: usuario.id,
    usuario: usuario.usuario,
    nombre: usuario.nombre,
    rol: usuario.rol,
  }

  await deps.repo.registrarAcceso(usuario.id)
  return { token: await deps.tokens.firmar(sesion), sesion }
}

/** Hash de bcrypt válido pero de una contraseña que nadie conoce. */
const HASH_DE_DESCARTE = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO1yZ0bQYqQlqJxJvQxQxQxQxQxQxQxQy'

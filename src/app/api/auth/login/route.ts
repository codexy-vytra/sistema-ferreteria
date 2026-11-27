import { cookies } from 'next/headers'
import { credencialesSchema } from '@/modules/auth/contratos'
import { iniciarSesion } from '@/modules/auth/application/iniciar-sesion'
import { hasherBcrypt } from '@/modules/auth/infrastructure/hash.bcrypt'
import { NOMBRE_COOKIE, tokensJose } from '@/modules/auth/infrastructure/jwt.jose'
import { crearRepoUsuarios } from '@/modules/auth/infrastructure/usuario.prisma.repo'
import { prisma } from '@/shared/db/prisma'
import { CredencialesInvalidasError, UsuarioInactivoError } from '@/modules/auth/domain/errores'

// bcrypt necesita el runtime de Node: en Edge no funciona.
export const runtime = 'nodejs'

export async function POST(request: Request) {
  const cuerpo = credencialesSchema.safeParse(await request.json().catch(() => null))
  if (!cuerpo.success) {
    return Response.json({ ok: false, error: 'Completá usuario y contraseña' }, { status: 400 })
  }

  try {
    const { token, sesion } = await iniciarSesion(cuerpo.data, {
      repo: crearRepoUsuarios(prisma),
      hasher: hasherBcrypt,
      tokens: tokensJose,
    })

    ;(await cookies()).set(NOMBRE_COOKIE, token, {
      httpOnly: true, // que ningún script pueda leer el token
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 12 * 60 * 60, // un turno de trabajo
    })

    return Response.json({ ok: true, usuario: { nombre: sesion.nombre, rol: sesion.rol } })
  } catch (error) {
    // El mensaje del dominio ya está pensado para mostrarse: no distingue entre
    // usuario inexistente y contraseña incorrecta.
    // Sólo los errores de autenticación se muestran tal cual. Cualquier otro
    // (la base caída, un bug) se registra en el servidor y no se le cuenta al
    // que intenta entrar.
    if (error instanceof CredencialesInvalidasError || error instanceof UsuarioInactivoError) {
      return Response.json({ ok: false, error: error.message }, { status: 401 })
    }
    console.error('Error al iniciar sesión', error)
    return Response.json({ ok: false, error: 'No se pudo iniciar sesión' }, { status: 500 })
  }
}

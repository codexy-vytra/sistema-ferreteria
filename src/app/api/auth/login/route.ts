import { cookies } from 'next/headers'
import { credencialesSchema } from '@/modules/auth/contratos'
import { iniciarSesion } from '@/modules/auth/application/iniciar-sesion'
import { hasherBcrypt } from '@/modules/auth/infrastructure/hash.bcrypt'
import { NOMBRE_COOKIE, tokensJose } from '@/modules/auth/infrastructure/jwt.jose'
import { crearRepoUsuarios } from '@/modules/auth/infrastructure/usuario.prisma.repo'
import { prisma } from '@/shared/db/prisma'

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
    const mensaje = error instanceof Error ? error.message : 'No se pudo iniciar sesión'
    return Response.json({ ok: false, error: mensaje }, { status: 401 })
  }
}

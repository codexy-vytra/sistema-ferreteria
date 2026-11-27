import { NextResponse, type NextRequest } from 'next/server'
import { NOMBRE_COOKIE, tokensJose } from '@/modules/auth/infrastructure/jwt.jose'

/**
 * Deja pasar solo a quien tenga una sesión válida.
 *
 * Corre en el runtime Edge, así que acá SOLO se verifica el token con jose.
 * Nada de bcrypt ni de Prisma: no funcionan en Edge.
 *
 * Esto es la primera barrera, no la única. Las páginas y las rutas de API
 * vuelven a leer la sesión por su cuenta: el middleware protege rutas, y lo
 * que hay que proteger son los datos.
 */
const RUTAS_PUBLICAS = ['/login', '/api/auth/login', '/api/salud']

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (RUTAS_PUBLICAS.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
    return NextResponse.next()
  }

  const token = request.cookies.get(NOMBRE_COOKIE)?.value
  const sesion = token ? await tokensJose.verificar(token) : null

  if (sesion) return NextResponse.next()

  // A una llamada de API se le responde 401; a una pantalla se la manda al
  // login. Redirigir una llamada de datos devolvería el HTML del login donde
  // el cliente espera JSON, y el error sería incomprensible.
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'No hay sesión iniciada' }, { status: 401 })
  }

  const destino = new URL('/login', request.url)
  if (pathname !== '/') destino.searchParams.set('volver', pathname)
  return NextResponse.redirect(destino)
}

export const config = {
  // Se excluyen los archivos estáticos y los iconos: no tiene sentido verificar
  // un token para servir una imagen, y hacerlo encarece cada pedido.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest).*)'],
}

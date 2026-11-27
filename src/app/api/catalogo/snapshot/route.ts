import { puede } from '@/modules/auth/domain/permisos'
import { etiquetaDeVersion } from '@/modules/catalogo/application/puertos'
import { crearRepoCatalogo } from '@/modules/catalogo/infrastructure/catalogo.prisma.repo'
import { prisma } from '@/shared/db/prisma'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Lo más que se puede pedir del principio de la lista. */
const PRIMEROS_MAXIMO = 1000

/**
 * El catálogo completo, para que el navegador busque sin ir al servidor.
 *
 * Se vuelve a pedir la sesión aunque el middleware ya la haya verificado: el
 * middleware protege rutas y esto devuelve datos del negocio. Una ruta que
 * entrega los precios y los costos de toda la ferretería no delega en otro su
 * control de acceso.
 *
 * Los costos se filtran acá, en el servidor. Mandarlos y esconderlos en la
 * pantalla no los esconde: quedan a la vista de cualquiera que mire la
 * respuesta.
 *
 * **"¿Cambió algo?" se contesta sin leer el catálogo.** El navegador manda
 * la versión que tiene (`If-None-Match`) y, si es la de ahora, la respuesta
 * es un 304 vacío: una consulta de milisegundos en vez de siete mil filas.
 *
 * `?primeros=250` devuelve solo el principio de la lista, para mostrar algo
 * apenas se entra mientras el resto llega.
 */
export async function GET(request: Request) {
  const sesion = await sesionActual()
  if (!sesion) return Response.json({ error: 'No hay sesión iniciada' }, { status: 401 })

  const conCostos = puede(sesion.rol, 'ver_costos')
  const repo = crearRepoCatalogo(prisma)
  const primeros = leerPrimeros(new URL(request.url).searchParams.get('primeros'))

  const encabezados = {
    // El catálogo cambia cuando alguien toca un precio, y además depende de
    // quién pregunta. No se cachea en intermediarios: la versión la lleva
    // el navegador y la pregunta la hace él.
    'Cache-Control': 'private, no-store',
  }

  // El principio de la lista no lleva versión: se reemplaza enseguida por el
  // catálogo entero, que es el que se guarda.
  if (primeros !== null) {
    return Response.json(await repo.snapshot(conCostos, { primeros }), { headers: encabezados })
  }

  const etiqueta = etiquetaDeVersion(await repo.version(), conCostos)
  if (request.headers.get('if-none-match') === etiqueta) {
    return new Response(null, { status: 304, headers: { ...encabezados, ETag: etiqueta } })
  }

  // La versión se toma ANTES de leer: si algo cambia mientras se arma la
  // respuesta, el navegador queda con una versión vieja y la próxima vez
  // vuelve a pedir. Al revés, se quedaría con datos viejos creyéndolos nuevos.
  const snapshot = await repo.snapshot(conCostos)
  return Response.json(snapshot, { headers: { ...encabezados, ETag: etiqueta } })
}

function leerPrimeros(texto: string | null): number | null {
  if (texto === null) return null
  const n = Number(texto)
  if (!Number.isInteger(n) || n <= 0) return null
  return Math.min(n, PRIMEROS_MAXIMO)
}

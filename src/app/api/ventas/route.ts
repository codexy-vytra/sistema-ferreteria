import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { registrarVenta } from '@/modules/ventas/application/registrar-venta'
import { ventaSolicitudSchema } from '@/modules/ventas/contratos'
import { CobroInvalidoError, ProductoDeVentaInexistenteError } from '@/modules/ventas/domain/errores'
import { crearRepoVentas } from '@/modules/ventas/infrastructure/ventas.prisma.repo'
import { prisma } from '@/shared/db/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Registra una venta.
 *
 * Es un Route Handler y no una Server Action porque tiene que poder salir
 * desde la cola offline (Fase 5), y desde el Service Worker no hay Server
 * Actions.
 *
 * Responde **200 también cuando la venta ya estaba registrada**. Un reintento
 * no es un error: el cliente mandó dos veces el mismo `clientRequestId` y lo
 * que necesita es el número de venta para sacarla de la cola. Devolverle un
 * 409 lo dejaría reintentando para siempre.
 */
export async function POST(request: Request) {
  const sesion = await sesionActual()
  if (!sesion) {
    return Response.json({ ok: false, error: 'No hay sesión iniciada' }, { status: 401 })
  }
  if (!puede(sesion.rol, 'vender')) {
    return Response.json({ ok: false, error: 'Tu usuario no puede vender' }, { status: 403 })
  }

  const cuerpo = ventaSolicitudSchema.safeParse(await request.json().catch(() => null))
  if (!cuerpo.success) {
    const primero = cuerpo.error.issues[0]
    return Response.json(
      { ok: false, error: primero?.message ?? 'La venta llegó incompleta' },
      { status: 400 },
    )
  }

  try {
    const venta = await registrarVenta(cuerpo.data, sesion.id, {
      repo: crearRepoVentas(prisma),
    })
    return Response.json({ ok: true, venta })
  } catch (error) {
    if (error instanceof CobroInvalidoError || error instanceof ProductoDeVentaInexistenteError) {
      return Response.json({ ok: false, error: error.message }, { status: 400 })
    }

    // Cualquier otra cosa es un problema nuestro y no del vendedor. El detalle
    // va al log del servidor; en pantalla, algo que se entienda en el mostrador.
    console.error('No se pudo registrar la venta', error)
    return Response.json(
      { ok: false, error: 'No se pudo registrar la venta. Probá de nuevo.' },
      { status: 500 },
    )
  }
}

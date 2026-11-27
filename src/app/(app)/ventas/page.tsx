import { redirect } from 'next/navigation'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { desdeQueDia, leerPeriodo } from '@/modules/ventas/domain/periodo'
import { crearRepoRegistro } from '@/modules/ventas/infrastructure/registro.prisma.repo'
import { PantallaVentas } from '@/modules/ventas/ui/PantallaVentas'
import { diaDe } from '@/shared/ui/fecha'
import { prisma } from '@/shared/db/prisma'
import { corregirMedioDePago, renglonesDeLaVenta } from './acciones'

export const metadata = { title: 'Ventas · Mi Ferretería' }
export const dynamic = 'force-dynamic'

/**
 * Cuántas ventas se traen de una.
 *
 * Es un tope de seguridad, no el filtro: el que recorta de verdad es el
 * período, que corta por fecha del lado del servidor. Esto existe para que
 * "Todo", con un año de ventas encima, no se traiga la tabla entera.
 */
const TOPE = 1000

export default async function Ventas({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>
}) {
  const sesion = await sesionActual()
  if (!sesion) redirect('/login')

  // Se verifica acá aunque la barra lateral ya esconda la sección: esconder
  // un enlace no impide escribir la dirección a mano.
  if (!puede(sesion.rol, 'ver_reportes')) redirect('/')

  const periodo = leerPeriodo((await searchParams).periodo)

  // El día se resuelve en el servidor, con la zona de la ferretería. El reloj
  // del navegador puede estar en cualquier lado, y "hoy" tiene que ser el
  // mismo en las tres PCs del mostrador.
  const ahora = new Date()
  const hoy = diaDe(ahora)
  const ayer = diaDe(new Date(ahora.getTime() - 24 * 60 * 60 * 1000))

  const ventas = await crearRepoRegistro(prisma).listar({
    medios: [],
    desde: desdeQueDia(periodo, hoy),
    limite: TOPE,
  })

  return (
    <PantallaVentas
      ventas={ventas}
      periodo={periodo}
      hoy={hoy}
      ayer={ayer}
      puedeEditar={puede(sesion.rol, 'anular_ventas')}
      onCambiarMedio={async (ventaId, medio) => {
        'use server'
        return corregirMedioDePago({ ventaId, medio })
      }}
      onVerRenglones={async (ventaId) => {
        'use server'
        return renglonesDeLaVenta(ventaId)
      }}
    />
  )
}

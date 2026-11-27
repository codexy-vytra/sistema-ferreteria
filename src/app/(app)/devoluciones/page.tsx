import { redirect } from 'next/navigation'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { leerMotivo } from '@/modules/ventas/domain/devoluciones'
import { desdeQueDia, leerPeriodo } from '@/modules/ventas/domain/periodo'
import { crearRepoDevoluciones } from '@/modules/ventas/infrastructure/devoluciones.prisma.repo'
import { PantallaDevoluciones } from '@/modules/ventas/ui/PantallaDevoluciones'
import { diaDe } from '@/shared/ui/fecha'
import { prisma } from '@/shared/db/prisma'

export const metadata = { title: 'Cambios y devoluciones · Mi Ferretería' }
export const dynamic = 'force-dynamic'

/** Un tope de seguridad, no el filtro: el que recorta es el período. */
const TOPE = 1000

export default async function Devoluciones({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; motivo?: string }>
}) {
  const sesion = await sesionActual()
  if (!sesion) redirect('/login')

  // La plata que se devolvió es un dato de la caja, como las ventas: lo ve
  // quien ve el registro de ventas. Esconder el enlace no alcanza.
  if (!puede(sesion.rol, 'ver_reportes')) redirect('/')

  const filtros = await searchParams
  // Arranca en el mes y no en hoy: las devoluciones son pocas, y lo que se
  // viene a mirar es qué hay para reclamar, que se junta de a varios días.
  const periodo = leerPeriodo(filtros.periodo ?? 'mes')
  const motivo = leerMotivo(filtros.motivo)

  const devoluciones = await crearRepoDevoluciones(prisma).listar({
    desde: desdeQueDia(periodo, diaDe(new Date())),
    motivo,
    limite: TOPE,
  })

  return <PantallaDevoluciones devoluciones={devoluciones} periodo={periodo} motivo={motivo} />
}

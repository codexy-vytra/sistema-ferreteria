import { redirect } from 'next/navigation'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { crearRepoFaltantes } from '@/modules/faltantes/infrastructure/faltantes.prisma.repo'
import { prisma } from '@/shared/db/prisma'
import { ListaDeFaltantes } from './ListaDeFaltantes'

export const metadata = { title: 'Proveedores · Mi Ferretería' }
export const dynamic = 'force-dynamic'

export default async function Proveedores() {
  const sesion = await sesionActual()
  if (!sesion) redirect('/login')

  // El permiso se verifica acá aunque la barra lateral ya esconda la sección:
  // esconder un enlace no impide escribir la dirección a mano.
  if (!puede(sesion.rol, 'anotar_faltantes')) redirect('/')

  const repo = crearRepoFaltantes(prisma)
  const [grupos, proveedores] = await Promise.all([
    repo.listar({ soloAbiertos: true }),
    repo.proveedores(),
  ])

  return (
    <ListaDeFaltantes
      grupos={grupos}
      proveedores={proveedores}
      puedeGestionar={puede(sesion.rol, 'gestionar_faltantes')}
    />
  )
}

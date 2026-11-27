import { redirect } from 'next/navigation'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { crearRepoFaltantes } from '@/modules/faltantes/infrastructure/faltantes.prisma.repo'
import { prisma } from '@/shared/db/prisma'
import { Buscador } from './Buscador'

export const metadata = { title: 'Precios · Mi Ferretería' }

export default async function Precios() {
  // El layout ya verificó la sesión; acá se la vuelve a leer para saber qué
  // puede hacer esta persona, que es una pregunta distinta de si entró o no.
  const sesion = await sesionActual()
  if (!sesion) redirect('/login')

  const puedeAnotar = puede(sesion.rol, 'anotar_faltantes')
  const puedeEditar = puede(sesion.rol, 'editar_precios')

  // Los proveedores bajan con la página y no cuando se abre el modal: son
  // unos 35 KB y ahorran una ida al servidor justo en el momento en que hay
  // un cliente esperando del otro lado del mostrador.
  const proveedores =
    puedeAnotar || puedeEditar ? await crearRepoFaltantes(prisma).proveedores() : []

  return (
    <Buscador
      // El rol va en la clave: si a alguien le cambian el rol, lo que tenía
      // guardado (con costos o sin) ya no le corresponde.
      claveDeSesion={`${sesion.id}:${sesion.rol}`}
      puedeEditar={puedeEditar}
      puedeAnotar={puedeAnotar}
      proveedores={proveedores}
    />
  )
}

import { redirect } from 'next/navigation'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { Armazon } from './_componentes/Armazon'

/**
 * Armazón de todo lo que está detrás del login.
 *
 * La sesión se lee acá una vez y baja a los componentes: el middleware ya
 * bloqueó el paso, pero esto protege los datos y no solo la ruta.
 */
export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const sesion = await sesionActual()
  if (!sesion) redirect('/login')

  return (
    <Armazon sesion={sesion} titulo="Mi Ferretería">
      {children}
    </Armazon>
  )
}

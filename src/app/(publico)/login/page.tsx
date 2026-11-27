import { redirect } from 'next/navigation'
import { FormularioLogin } from '@/modules/auth/ui/FormularioLogin'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { SelectorTema } from '@/shared/ui/SelectorTema'

export const metadata = { title: 'Entrar · Mi Ferretería' }

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>
}) {
  // Si ya hay sesión, no tiene sentido mostrar el formulario.
  if (await sesionActual()) redirect('/')

  const { volver } = await searchParams
  // Solo se acepta una ruta interna: un `volver` con una URL completa sería
  // una redirección abierta a un sitio ajeno.
  // También se rechaza la barra invertida: el navegador lee "/\sitio" como "//sitio".
  const destino =
    volver?.startsWith('/') && !volver.startsWith('//') && !volver.includes('\\') ? volver : '/'

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Mi Ferretería</h1>
            <p className="mt-1 text-sm text-[var(--color-texto-suave)]">
              Consulta de precios, stock y ventas
            </p>
          </div>
          <SelectorTema />
        </div>

        <div className="rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] p-6">
          <FormularioLogin volverA={destino} />
        </div>
      </div>
    </main>
  )
}

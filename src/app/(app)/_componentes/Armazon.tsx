'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { usePreferenciaLocal } from '@/shared/ui/preferencia-local'
import { LogOut, Menu } from 'lucide-react'
import type { SesionUsuario } from '@/modules/auth/contratos'
import { olvidarElCatalogo } from '@/modules/busqueda/ui/catalogo-en-memoria'
import { SelectorTema } from '@/shared/ui/SelectorTema'
import { BarraLateral, CLAVE_BARRA, SECCIONES } from './BarraLateral'

type EstadoBarra = 'abierta' | 'plegada'

const NOMBRE_ROL: Record<SesionUsuario['rol'], string> = {
  ADMIN: 'Administrador',
  ENCARGADO: 'Encargado',
  VENDEDOR: 'Vendedor',
}

/**
 * Armazón del sistema: barra lateral, encabezado y el contenido de cada página.
 *
 * En pantalla grande la barra se pliega a solo iconos y el estado queda
 * guardado; en celular se comporta como un cajón que se abre por encima.
 *
 * El contenido ocupa exactamente el alto de la ventana y el scroll vive
 * adentro, no en la página: así el buscador y el encabezado quedan siempre a
 * la vista, que es lo que hace falta cuando se encadena una consulta atrás de
 * otra.
 */
export function Armazon({
  sesion,
  titulo,
  children,
}: {
  sesion: SesionUsuario
  /** Lo que se muestra si la ruta no está en el menú. */
  titulo: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const ruta = usePathname()

  // El encabezado dice en qué sección se está, sacándolo del mismo menú que
  // la barra lateral. El layout es uno solo para todas las pantallas, así que
  // un título fijo decía "Consulta de precios" también en Proveedores.
  const tituloDeLaRuta = SECCIONES.find((s) => s.href === ruta)?.etiqueta ?? titulo
  const [estadoBarra, guardarBarra] = usePreferenciaLocal<EstadoBarra>(CLAVE_BARRA, 'abierta')
  const plegada = estadoBarra === 'plegada'
  const [abiertaEnMovil, setAbiertaEnMovil] = useState(false)

  const alternarPlegada = useCallback(() => {
    guardarBarra(plegada ? 'abierta' : 'plegada')
  }, [plegada, guardarBarra])

  const cerrarEnMovil = useCallback(() => setAbiertaEnMovil(false), [])

  // Escape cierra el cajón en celular, como cualquier capa que tape la pantalla.
  useEffect(() => {
    if (!abiertaEnMovil) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbiertaEnMovil(false)
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [abiertaEnMovil])

  async function salir() {
    // El catálogo guardado en memoria es de esta sesión: con costos, si los
    // veía. El que entre después no lo tiene que encontrar.
    olvidarElCatalogo()
    await fetch('/api/auth/logout', { method: 'POST' })
    router.replace('/login')
    router.refresh()
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <BarraLateral
        plegada={plegada}
        alternarPlegada={alternarPlegada}
        abiertaEnMovil={abiertaEnMovil}
        cerrarEnMovil={cerrarEnMovil}
        rol={sesion.rol}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[var(--alto-encabezado)] shrink-0 items-center gap-3 border-b border-[var(--color-borde)] bg-[var(--color-superficie)] px-3">
          <button
            type="button"
            onClick={() => setAbiertaEnMovil(true)}
            aria-label="Abrir el menú"
            className="grid size-9 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)] md:hidden"
          >
            <Menu size={20} />
          </button>

          <h1 className="truncate text-base font-semibold tracking-tight">{tituloDeLaRuta}</h1>

          <div className="ml-auto flex items-center gap-2">
            <SelectorTema />

            <div className="hidden text-right leading-tight sm:block">
              <div className="truncate text-xs font-medium">{sesion.nombre}</div>
              <div className="text-[0.6875rem] text-[var(--color-texto-suave)]">
                {NOMBRE_ROL[sesion.rol]}
              </div>
            </div>

            <button
              type="button"
              onClick={salir}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="grid size-9 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-error)]"
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  )
}

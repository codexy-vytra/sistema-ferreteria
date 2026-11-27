'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  Boxes,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  ClipboardList,
  Settings,
  Tags,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import type { Rol } from '@/modules/auth/contratos'
import { puede, type Permiso } from '@/modules/auth/domain/permisos'

export const CLAVE_BARRA = 'ferreteria.barra'

interface Seccion {
  href: string
  etiqueta: string
  Icono: typeof Search
  /** Sin este permiso, la sección ni se muestra. */
  permiso?: Permiso
  /** Todavía no construida: se ve, pero no se puede entrar. */
  pendiente?: boolean
}

/**
 * Las secciones del sistema, en el orden en que se usan.
 *
 * "Precios" va primera porque es lo que se abre todo el día. Las que todavía
 * no existen se muestran apagadas en vez de esconderse: así se ve hacia dónde
 * va el sistema y nadie busca algo que no está.
 */
export const SECCIONES: Seccion[] = [
  { href: '/', etiqueta: 'Precios', Icono: Search },
  { href: '/productos', etiqueta: 'Productos', Icono: Tags, permiso: 'editar_precios', pendiente: true },
  { href: '/ventas', etiqueta: 'Ventas', Icono: Receipt },
  { href: '/devoluciones', etiqueta: 'Cambios y devoluciones', Icono: Undo2, permiso: 'ver_reportes' },
  { href: '/proveedores', etiqueta: 'Proveedores', Icono: ClipboardList, permiso: 'anotar_faltantes' },
  { href: '/stock', etiqueta: 'Stock', Icono: Boxes, permiso: 'ajustar_stock', pendiente: true },
  { href: '/clientes', etiqueta: 'Clientes', Icono: Users, pendiente: true },
  { href: '/reportes', etiqueta: 'Reportes', Icono: BarChart3, permiso: 'ver_reportes', pendiente: true },
  { href: '/configuracion', etiqueta: 'Configuración', Icono: Settings, permiso: 'editar_precios', pendiente: true },
]

export function BarraLateral({
  plegada,
  alternarPlegada,
  abiertaEnMovil,
  cerrarEnMovil,
  rol,
}: {
  plegada: boolean
  alternarPlegada: () => void
  abiertaEnMovil: boolean
  cerrarEnMovil: () => void
  rol: Rol
}) {
  const ruta = usePathname()
  const visibles = SECCIONES.filter((s) => !s.permiso || puede(rol, s.permiso))

  return (
    <>
      {/* Fondo oscuro detrás del menú en celular. */}
      {abiertaEnMovil && (
        <div
          onClick={cerrarEnMovil}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
        />
      )}

      <nav
        aria-label="Secciones del sistema"
        data-plegada={plegada}
        className={`
          fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--color-borde)]
          bg-[var(--color-superficie)] transition-[width,transform] duration-200 ease-out
          md:static md:translate-x-0
          ${abiertaEnMovil ? 'translate-x-0' : '-translate-x-full'}
          ${plegada ? 'w-[var(--ancho-barra-plegada)]' : 'w-[var(--ancho-barra)]'}
        `}
      >
        <div className="flex h-[var(--alto-encabezado)] shrink-0 items-center gap-2 border-b border-[var(--color-borde)] px-3">
          {!plegada && (
            <span className="truncate text-sm font-semibold tracking-tight">
              Mi Ferretería
            </span>
          )}

          <button
            type="button"
            onClick={alternarPlegada}
            aria-expanded={!plegada}
            aria-label={plegada ? 'Desplegar el menú' : 'Plegar el menú'}
            title={plegada ? 'Desplegar el menú' : 'Plegar el menú'}
            className="ml-auto hidden size-9 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-texto)] md:grid"
          >
            {plegada ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>

          <button
            type="button"
            onClick={cerrarEnMovil}
            aria-label="Cerrar el menú"
            className="ml-auto grid size-9 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)] md:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
          {visibles.map(({ href, etiqueta, Icono, pendiente }) => {
            const activa = ruta === href
            const contenido = (
              <>
                <Icono size={18} aria-hidden="true" className="shrink-0" />
                {!plegada && (
                  <>
                    <span className="truncate">{etiqueta}</span>
                    {pendiente && (
                      <span className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[0.625rem] font-medium tracking-wide text-[var(--color-texto-suave)] ring-1 ring-[var(--color-borde)]">
                        pronto
                      </span>
                    )}
                  </>
                )}
              </>
            )

            // 44px de alto: es el mínimo para que se pueda tocar sin errarle,
            // y acá además se usa con las manos ocupadas.
            const clases = `flex h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 ${
              plegada ? 'justify-center' : ''
            }`

            if (pendiente) {
              return (
                <li key={href}>
                  <span
                    aria-disabled="true"
                    title={`${etiqueta} — todavía no disponible`}
                    className={`${clases} cursor-not-allowed text-[var(--color-texto-suave)] opacity-55`}
                  >
                    {contenido}
                  </span>
                </li>
              )
            }

            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={cerrarEnMovil}
                  aria-current={activa ? 'page' : undefined}
                  title={plegada ? etiqueta : undefined}
                  className={`${clases} cursor-pointer ${
                    activa
                      ? 'bg-[var(--color-acento-suave)] font-medium text-[var(--color-acento)]'
                      : 'text-[var(--color-texto)] hover:bg-[var(--color-superficie-2)]'
                  }`}
                >
                  {contenido}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </>
  )
}

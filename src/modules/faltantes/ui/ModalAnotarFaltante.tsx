'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { ContadorCantidad } from '@/shared/ui/ContadorCantidad'
import { normalizarCantidad } from '@/shared/dominio/cantidad'
import type { ProveedorElegible, ResultadoFaltante } from '@/modules/faltantes/contratos'
import { SelectorProveedor } from './SelectorProveedor'

/** Lo que se sabe del artículo que se va a anotar. */
export interface ArticuloParaAnotar {
  codigoInterno: string | null
  descripcion: string
  /** El proveedor principal del producto, para proponerlo ya elegido. */
  proveedorSugerido: string | null
}

/**
 * Anotar algo para pedirle al proveedor.
 *
 * Esto se usa con un cliente enfrente diciendo "¿no tenés de tal?", así que
 * **lo único obligatorio es apretar Enter**: viene con la cantidad en 1, la
 * descripción completa con el nombre del artículo y el proveedor habitual ya
 * elegido. Los tres se pueden cambiar, pero no hace falta tocar ninguno.
 *
 * El proveedor se puede dejar vacío. Anotar que falta algo no puede quedar
 * bloqueado por no acordarse a quién se le compra: queda en "Sin proveedor" y
 * se resuelve después, con tiempo.
 */
export function ModalAnotarFaltante({
  articulo,
  proveedores,
  onCerrar,
  onAnotar,
}: {
  articulo: ArticuloParaAnotar
  proveedores: ProveedorElegible[]
  onCerrar: () => void
  onAnotar: (datos: {
    codigoInterno: string | null
    descripcion: string
    proveedorId: string | null
    cantidad: number
    notas: string | null
  }) => Promise<ResultadoFaltante>
}) {
  const [cantidad, setCantidad] = useState(1)
  const [descripcion, setDescripcion] = useState(articulo.descripcion)
  const [proveedorId, setProveedorId] = useState<string | null>(articulo.proveedorSugerido)
  const [notas, setNotas] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const botonAnotar = useRef<HTMLButtonElement>(null)

  // El foco arranca en "Anotar", no en un campo: así Enter alcanza para el
  // caso normal, que es una unidad del artículo al proveedor de siempre.
  useEffect(() => {
    botonAnotar.current?.focus()
  }, [])

  const listo = normalizarCantidad(cantidad) > 0 && descripcion.trim().length >= 2

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    if (!listo || guardando) return
    setError(null)
    setGuardando(true)
    try {
      const resultado = await onAnotar({
        codigoInterno: articulo.codigoInterno,
        descripcion: descripcion.trim(),
        proveedorId,
        cantidad: normalizarCantidad(cantidad),
        notas: notas.trim() === '' ? null : notas.trim(),
      })
      if (resultado.ok) onCerrar()
      else setError(resultado.error)
    } catch {
      setError('No se pudo anotar. Revisá la conexión e intentá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-anotar"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="titulo-anotar" className="text-base font-semibold">
              Anotar para pedir
            </h2>
            {articulo.codigoInterno && (
              <p className="tabular mt-0.5 text-xs text-[var(--color-texto-suave)]">
                Código {articulo.codigoInterno}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={enviar} className="flex flex-col gap-4 px-5 py-4">
          <div className="flex items-end gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--color-texto-suave)]">Cantidad</span>
              <ContadorCantidad
                valor={cantidad}
                etiqueta={articulo.descripcion}
                onCambiar={(c) => setCantidad(c)}
                onSumar={(d) => setCantidad((c) => normalizarCantidad(c + d))}
              />
            </label>

            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--color-texto-suave)]">
                Qué hay que pedir
              </span>
              <input
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className={claseCampo}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--color-texto-suave)]">
              A quién se le pide <span className="font-normal">(se puede dejar vacío)</span>
            </span>
            <SelectorProveedor
              proveedores={proveedores}
              elegido={proveedorId}
              onElegir={setProveedorId}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--color-texto-suave)]">
              Nota <span className="font-normal">(opcional)</span>
            </span>
            <input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="lo pidió un cliente, urgente, etc."
              className={claseCampo}
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
            >
              {error}
            </p>
          )}

          <p className="text-xs text-[var(--color-texto-suave)]">
            Si este artículo ya estaba anotado para el mismo proveedor, se le suma la cantidad en
            vez de dejar dos renglones.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCerrar}
              className="h-11 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              Cancelar
            </button>
            <button
              ref={botonAnotar}
              type="submit"
              disabled={!listo || guardando}
              className="h-11 flex-1 cursor-pointer rounded-lg bg-[var(--color-acento)] px-5 text-sm font-semibold text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {guardando ? 'Anotando…' : 'Anotar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const claseCampo =
  'h-10 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]'

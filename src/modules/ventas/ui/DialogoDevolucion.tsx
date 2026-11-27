'use client'

import { useEffect, useRef, useState } from 'react'
import { Undo2, X } from 'lucide-react'
import { etiquetaDeMotivo, type Devolucion, type MotivoDevolucion } from '../domain/carrito'

/**
 * Por qué se devuelve un artículo.
 *
 * Son dos casos y la diferencia importa más que el detalle: lo que vino roto
 * no se puede volver a vender, y lo que no le sirvió vuelve al estante. Por
 * eso cada opción dice qué pasa con el stock, en vez de dejar que el vendedor
 * lo adivine.
 *
 * Lo fallado pide contar qué tiene: queda anotado en Cambios y devoluciones
 * para reclamarlo, y un "fallado" sin más no sirve para reclamar nada.
 */
export function DialogoDevolucion({
  nombre,
  inicial,
  onConfirmar,
  onCancelar,
}: {
  nombre: string
  /** El motivo que ya tenía, si se está corrigiendo. */
  inicial: Devolucion | null
  onConfirmar: (devolucion: Devolucion) => void
  onCancelar: () => void
}) {
  const [motivo, setMotivo] = useState<MotivoDevolucion | null>(inicial?.motivo ?? null)
  const [detalle, setDetalle] = useState(inicial?.detalle ?? '')
  const campo = useRef<HTMLTextAreaElement>(null)

  const falta =
    motivo === null
      ? 'Elegí por qué lo devuelve.'
      : motivo === 'FALLADO' && detalle.trim() === ''
        ? 'Contá qué tiene: queda anotado para reclamarlo.'
        : null

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCancelar()
      }
    }
    window.addEventListener('keydown', alTeclear, true)
    return () => window.removeEventListener('keydown', alTeclear, true)
  }, [onCancelar])

  function elegir(m: MotivoDevolucion) {
    setMotivo(m)
    // Lo fallado pide el detalle: el foco va derecho ahí.
    if (m === 'FALLADO') requestAnimationFrame(() => campo.current?.focus())
  }

  function confirmar() {
    if (falta !== null || motivo === null) return
    onConfirmar({ motivo, detalle: detalle.trim() })
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancelar()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-devolucion"
        className="w-full max-w-md rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="titulo-devolucion" className="flex items-center gap-2 text-base font-semibold">
              <Undo2 size={17} aria-hidden="true" className="text-[var(--color-error)]" />
              Devolución
            </h2>
            <p className="mt-0.5 truncate text-xs text-[var(--color-texto-suave)]" title={nombre}>
              {nombre}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelar}
            aria-label="Cerrar"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-4 px-5 py-4">
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-xs font-medium text-[var(--color-texto-suave)]">
              ¿Por qué lo devuelve?
            </legend>
            <OpcionMotivo
              motivo="FALLADO"
              explica="No vuelve al stock. Queda anotado en Cambios y devoluciones."
              elegido={motivo === 'FALLADO'}
              onElegir={elegir}
            />
            <OpcionMotivo
              motivo="NO_LE_SIRVIO"
              explica="Funciona: vuelve al stock."
              elegido={motivo === 'NO_LE_SIRVIO'}
              onElegir={elegir}
            />
          </fieldset>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--color-texto-suave)]">
              ¿Qué pasó?{' '}
              <span className="font-normal">
                {motivo === 'FALLADO' ? '(qué se rompió o qué no anda)' : '(opcional)'}
              </span>
            </span>
            <textarea
              ref={campo}
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  confirmar()
                }
              }}
              maxLength={300}
              rows={2}
              placeholder={
                motivo === 'NO_LE_SIRVIO' ? 'Era de otra medida…' : 'No enciende, se partió…'
              }
              className="w-full resize-none rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 py-2 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
            />
          </label>

          {falta && <p className="text-sm text-[var(--color-texto-suave)]">{falta}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancelar}
              className="h-11 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={falta !== null}
              className="h-11 flex-1 cursor-pointer rounded-lg bg-[var(--color-error)] px-5 text-sm font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {inicial ? 'Guardar el motivo' : 'Pasar a devolución'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function OpcionMotivo({
  motivo,
  explica,
  elegido,
  onElegir,
}: {
  motivo: MotivoDevolucion
  explica: string
  elegido: boolean
  onElegir: (m: MotivoDevolucion) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onElegir(motivo)}
      aria-pressed={elegido}
      className={`flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ${
        elegido
          ? 'border-[var(--color-error)] bg-[var(--color-error)]/10'
          : 'border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
      }`}
    >
      <span className="text-sm font-semibold">{etiquetaDeMotivo(motivo)}</span>
      <span className="text-xs text-[var(--color-texto-suave)]">{explica}</span>
    </button>
  )
}

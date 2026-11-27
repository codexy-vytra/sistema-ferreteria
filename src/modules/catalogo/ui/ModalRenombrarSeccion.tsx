'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { ResultadoRenombre } from '@/modules/catalogo/contratos'

/**
 * Cambiar el nombre de una sección o de una subsección de la lista.
 *
 * Los dos títulos salieron de los renglones de encabezado de la planilla, así
 * que vienen como los escribió quien armó la lista: alguno quedó cortado, otro
 * en singular y otro con una falta. Este es el lugar para arreglarlos.
 *
 * El cambio toca todos los artículos del grupo a la vez, y eso se avisa antes
 * de apretar: renombrar 180 artículos sin saberlo sería una sorpresa
 * desagradable.
 *
 * Es el mismo diálogo para los dos niveles porque es la misma operación: lo
 * único que cambia es a cuántos artículos alcanza y cómo se llama en pantalla.
 */
export function ModalRenombrarSeccion({
  subcategoria,
  cantidad,
  dentroDe,
  onCerrar,
  onRenombrar,
}: {
  subcategoria: string
  /** Cuántos artículos hay en el grupo, para avisar el alcance del cambio. */
  cantidad: number
  /**
   * La sección de la que cuelga, cuando lo que se renombra es una subsección.
   * Sirve para ubicarse: "1/8" solo no dice de qué, "1/8 en TORNILLOS" sí.
   */
  dentroDe?: string | null
  onCerrar: () => void
  onRenombrar: (nueva: string) => Promise<ResultadoRenombre>
}) {
  const esSubseccion = dentroDe !== undefined
  const queEs = esSubseccion ? 'subsección' : 'sección'
  const [nueva, setNueva] = useState(subcategoria)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    campo.current?.focus()
    campo.current?.select()
  }, [])

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  const sinCambios = nueva.trim() === subcategoria

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const resultado = await onRenombrar(nueva.trim())
      if (resultado.ok) onCerrar()
      else setError(resultado.error)
    } catch {
      setError('No se pudo guardar. Revisá la conexión e intentá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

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
        aria-labelledby="titulo-seccion"
        className="w-full max-w-md rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="titulo-seccion" className="text-base font-semibold">
              Modificar la {queEs}
            </h2>
            <p className="tabular mt-0.5 truncate text-xs text-[var(--color-texto-suave)]">
              {cantidad} {cantidad === 1 ? 'artículo' : 'artículos'}
              {dentroDe ? ` · en ${dentroDe}` : ''}
            </p>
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
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--color-texto-suave)]">
              Nombre de la {queEs}
            </span>
            <input
              ref={campo}
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              className="h-10 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
            />
          </label>

          <p className="text-xs text-[var(--color-texto-suave)]">
            El nombre cambia en los {cantidad} artículos de la {queEs}. Si le ponés el nombre de
            otra {queEs} que ya existe
            {esSubseccion ? ' de la misma sección' : ''}, las dos se juntan en una: es la forma de
            arreglar la misma {queEs} escrita de dos maneras.
          </p>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCerrar}
              className="h-10 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || sinCambios || nueva.trim().length < 2}
              className="h-10 cursor-pointer rounded-lg bg-[var(--color-acento)] px-5 text-sm font-medium text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

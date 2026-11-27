'use client'

import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import type { ResultadoOrganizar } from '@/modules/catalogo/contratos'

/**
 * Correr una categoría a otro lugar de la lista.
 *
 * Lo que faltaba para poder acomodar la lista sin pedirle nada a nadie: se
 * podía renombrar una categoría y cambiarle los artículos, pero no moverla,
 * porque el orden salía del código y el código no se toca.
 *
 * Se elige el destino por NOMBRE de categoría y no arrastrando: la lista
 * tiene cuatrocientas y arrastrar una cuatrocientos renglones hacia arriba
 * no es una interacción, es una penitencia.
 */
export function ModalMoverCategoria({
  categoria,
  cantidad,
  categorias,
  onCerrar,
  onMover,
}: {
  categoria: string
  /** Cuántos artículos se mueven con ella. */
  cantidad: number
  /** Todas, en el orden en que están hoy. */
  categorias: readonly string[]
  onCerrar: () => void
  onMover: (antesDe: string | null) => Promise<ResultadoOrganizar>
}) {
  const [buscado, setBuscado] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  // Ponerla delante de sí misma no es moverla, así que no se ofrece.
  const destinos = useMemo(() => {
    const texto = buscado.trim().toLowerCase()
    return categorias
      .filter((c) => c !== categoria)
      .filter((c) => texto === '' || c.toLowerCase().includes(texto))
  }, [categorias, categoria, buscado])

  async function mover(antesDe: string | null) {
    setGuardando(true)
    setError(null)
    try {
      const resultado = await onMover(antesDe)
      if (resultado.ok) onCerrar()
      else setError(resultado.error)
    } catch {
      setError('No se pudo mover. Revisá la conexión e intentá de nuevo.')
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
        aria-labelledby="titulo-mover"
        className="flex max-h-[80vh] w-full max-w-md flex-col rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="titulo-mover" className="truncate text-base font-semibold">
              Mover {categoria}
            </h2>
            <p className="tabular mt-0.5 text-xs text-[var(--color-texto-suave)]">
              {cantidad} {cantidad === 1 ? 'artículo' : 'artículos'} se mueven con ella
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

        <div className="border-b border-[var(--color-borde)] px-5 py-3">
          <input
            autoFocus
            value={buscado}
            onChange={(e) => setBuscado(e.target.value)}
            placeholder="Buscá la categoría de destino…"
            className="h-9 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
          />
          <p className="mt-2 text-xs text-[var(--color-texto-suave)]">
            Elegí delante de cuál la querés poner.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mx-5 mt-3 rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
          >
            {error}
          </p>
        )}

        <ul className="min-h-0 flex-1 overflow-auto px-2 py-2">
          <li>
            <button
              type="button"
              disabled={guardando}
              onClick={() => void mover(null)}
              className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-[var(--color-superficie-2)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Al final de la lista
            </button>
          </li>
          {destinos.map((c) => (
            <li key={c}>
              <button
                type="button"
                disabled={guardando}
                onClick={() => void mover(c)}
                className="w-full cursor-pointer truncate rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--color-superficie-2)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Antes de <span className="font-medium">{c}</span>
              </button>
            </li>
          ))}
          {destinos.length === 0 && (
            <li className="px-3 py-4 text-center text-xs text-[var(--color-texto-suave)]">
              Ninguna categoría coincide con “{buscado}”.
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}

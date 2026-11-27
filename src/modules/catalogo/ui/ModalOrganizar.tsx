'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  ALCANCES_DE_ORGANIZACION,
  type AlcanceDeOrganizacion,
  type ResultadoOrganizar,
} from '@/modules/catalogo/contratos'

/**
 * Acomodar la lista a mano.
 *
 * El dueño conoce su mercadería y va mucho más rápido tocando la lista que
 * explicando qué hay que cambiar. Esto es lo que se lo permite: una sola
 * operación que crea una categoría —escribiendo un nombre que no existe—,
 * mueve artículos a otra, los saca de la que tenían y corre dónde empieza
 * una, que es lo que más se usa y lo que más cuesta explicar.
 *
 * Lo que la hace poderosa es el alcance, y es lo mismo que la hace
 * peligrosa: por eso se elige a mano, nunca viene elegido el que toca a
 * muchos, y el botón dice cuántos artículos va a mover antes de apretarlo.
 */

export interface ArticuloAOrganizar {
  codigoInterno: string
  nombre: string
  categoria: string | null
  subcategoria: string | null
  /** Cuántos artículos toca cada alcance, contados sobre la lista en pantalla. */
  cuantos: Record<AlcanceDeOrganizacion, number>
}

const COMO_SE_LLAMA: Record<AlcanceDeOrganizacion, string> = {
  UNO: 'Solo este artículo',
  DESDE_ACA: 'Desde este hasta el final de la categoría',
  SUBCATEGORIA: 'Toda la subcategoría',
  CATEGORIA: 'Toda la categoría',
}

export function ModalOrganizar({
  articulo,
  categorias,
  subcategorias,
  onCerrar,
  onOrganizar,
}: {
  articulo: ArticuloAOrganizar
  /** Las que ya existen, para elegir sin tipear y sin inventar variantes. */
  categorias: readonly string[]
  subcategorias: readonly string[]
  onCerrar: () => void
  onOrganizar: (datos: {
    alcance: AlcanceDeOrganizacion
    categoria: string | null
    subcategoria: string | null
  }) => Promise<ResultadoOrganizar>
}) {
  const [alcance, setAlcance] = useState<AlcanceDeOrganizacion>('UNO')
  const [categoria, setCategoria] = useState(articulo.categoria ?? '')
  const [subcategoria, setSubcategoria] = useState(articulo.subcategoria ?? '')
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

  const cuantos = articulo.cuantos[alcance]
  const sinCambios =
    categoria.trim() === (articulo.categoria ?? '') &&
    subcategoria.trim() === (articulo.subcategoria ?? '')

  // Una categoría que no está en la lista se va a crear al guardar, y eso
  // conviene decirlo: la mayoría de las veces que pasa es un error de tipeo.
  const esNueva = useMemo(
    () => categoria.trim() !== '' && !categorias.includes(categoria.trim()),
    [categoria, categorias],
  )

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const resultado = await onOrganizar({
        alcance,
        categoria: categoria.trim() === '' ? null : categoria.trim(),
        subcategoria: subcategoria.trim() === '' ? null : subcategoria.trim(),
      })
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
        aria-labelledby="titulo-organizar"
        className="w-full max-w-lg rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="titulo-organizar" className="text-base font-semibold">
              Acomodar en la lista
            </h2>
            <p className="mt-0.5 truncate text-xs text-[var(--color-texto-suave)]">
              {articulo.nombre}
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
              Categoría{' '}
              {esNueva && <span className="text-[var(--color-alerta)]">· se va a crear</span>}
            </span>
            <input
              ref={campo}
              value={categoria}
              list="categorias-que-existen"
              onChange={(e) => setCategoria(e.target.value)}
              placeholder="Sin categoría"
              className="h-10 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
            />
            <datalist id="categorias-que-existen">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--color-texto-suave)]">
              Subcategoría
            </span>
            <input
              value={subcategoria}
              list="subcategorias-que-existen"
              onChange={(e) => setSubcategoria(e.target.value)}
              placeholder="Sin subcategoría"
              className="h-10 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
            />
            <datalist id="subcategorias-que-existen">
              {subcategorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-xs font-medium text-[var(--color-texto-suave)]">
              ¿A cuáles se lo aplico?
            </legend>
            {ALCANCES_DE_ORGANIZACION.map((a) => (
              <label
                key={a}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--color-superficie-2)]"
              >
                <input
                  type="radio"
                  name="alcance"
                  value={a}
                  checked={alcance === a}
                  onChange={() => setAlcance(a)}
                  className="accent-[var(--color-acento)]"
                />
                <span className="min-w-0 flex-1">{COMO_SE_LLAMA[a]}</span>
                <span className="tabular shrink-0 text-xs text-[var(--color-texto-suave)]">
                  {articulo.cuantos[a]}
                </span>
              </label>
            ))}
          </fieldset>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCerrar}
              className="h-10 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || sinCambios}
              className="h-10 cursor-pointer rounded-lg bg-[var(--color-acento)] px-5 text-sm font-medium text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {guardando
                ? 'Guardando…'
                : `Mover ${cuantos} ${cuantos === 1 ? 'artículo' : 'artículos'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { normalizarTexto } from '@/shared/dominio/texto-busqueda'
import type { ProveedorElegible } from '@/modules/faltantes/contratos'

/**
 * Elegir a quién se le pide.
 *
 * Hay unos 770 proveedores, así que una lista desplegable común no sirve:
 * encontrar "FERRALSUR" ahí adentro lleva más tiempo que anotar el faltante.
 * Esto es un campo donde se escribe y la lista se filtra mientras se tipea,
 * con las flechas y Enter para elegir.
 *
 * El filtro usa la MISMA normalización que el buscador de precios: sin
 * acentos y sin distinguir mayúsculas, así "ferralsur" encuentra "FERRALSUR" y
 * "garcia" encuentra "GARCÍA". Que sea la misma función importa porque es la
 * que la gente ya aprendió a usar en la otra pantalla.
 */

/** Cuántas opciones se muestran. Más que esto se vuelve una pared de texto. */
const MAXIMO_VISIBLES = 8

export function SelectorProveedor({
  proveedores,
  elegido,
  onElegir,
}: {
  proveedores: ProveedorElegible[]
  elegido: string | null
  onElegir: (id: string | null) => void
}) {
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [resaltado, setResaltado] = useState(0)
  const campo = useRef<HTMLInputElement>(null)
  const idLista = useId()

  const nombreElegido = useMemo(
    () => proveedores.find((p) => p.id === elegido)?.nombre ?? null,
    [proveedores, elegido],
  )

  const coincidencias = useMemo(() => {
    const consulta = normalizarTexto(texto)
    if (consulta === '') return proveedores.slice(0, MAXIMO_VISIBLES)

    // Los que EMPIEZAN con lo tipeado van primero: quien escribe "al" busca
    // FERRALSUR, no "CENTRO BULONERIA / ferral sur".
    const empiezan: ProveedorElegible[] = []
    const contienen: ProveedorElegible[] = []
    for (const p of proveedores) {
      const nombre = normalizarTexto(p.nombre)
      if (nombre.startsWith(consulta)) empiezan.push(p)
      else if (nombre.includes(consulta)) contienen.push(p)
      if (empiezan.length >= MAXIMO_VISIBLES) break
    }
    return [...empiezan, ...contienen].slice(0, MAXIMO_VISIBLES)
  }, [proveedores, texto])

  function elegir(p: ProveedorElegible | null) {
    onElegir(p?.id ?? null)
    setTexto('')
    setAbierto(false)
    setResaltado(0)
  }

  function alTeclear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAbierto(true)
      const paso = e.key === 'ArrowDown' ? 1 : -1
      setResaltado((i) => {
        const total = coincidencias.length
        return total === 0 ? 0 : (i + paso + total) % total
      })
      return
    }

    if (e.key === 'Enter') {
      // Solo se traga el Enter si hay algo que elegir. Con el campo vacío,
      // Enter tiene que llegar al formulario y anotar el faltante: es el
      // camino rápido y no se le puede poner un obstáculo en el medio.
      const p = coincidencias[resaltado]
      if (abierto && p) {
        e.preventDefault()
        elegir(p)
      }
      return
    }

    if (e.key === 'Escape' && abierto) {
      // Cierra la lista sin cerrar el modal entero.
      e.stopPropagation()
      setAbierto(false)
    }
  }

  if (nombreElegido !== null && !abierto) {
    return (
      <div className="flex h-10 items-center gap-2 rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3">
        <Check size={15} aria-hidden="true" className="shrink-0 text-[var(--color-efectivo)]" />
        <span className="min-w-0 flex-1 truncate text-sm" title={nombreElegido}>
          {nombreElegido}
        </span>
        <button
          type="button"
          onClick={() => {
            setAbierto(true)
            requestAnimationFrame(() => campo.current?.focus())
          }}
          className="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-xs text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
        >
          Cambiar
        </button>
        <button
          type="button"
          onClick={() => elegir(null)}
          aria-label="Quitar el proveedor"
          title="Dejarlo sin proveedor"
          className="grid size-6 shrink-0 cursor-pointer place-items-center rounded text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative">
      <div className="flex h-10 items-center rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] focus-within:border-[var(--color-acento)]">
        <input
          ref={campo}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
            setAbierto(true)
            setResaltado(0)
          }}
          onFocus={() => setAbierto(true)}
          // El cierre se demora un instante: sin eso, el clic en una opción
          // la desmonta antes de que llegue a registrarse.
          onBlur={() => setTimeout(() => setAbierto(false), 120)}
          onKeyDown={alTeclear}
          placeholder="Escribí el proveedor, o dejalo vacío"
          role="combobox"
          aria-expanded={abierto}
          aria-controls={idLista}
          aria-autocomplete="list"
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
        />
        <ChevronDown
          size={15}
          aria-hidden="true"
          className="mr-2 shrink-0 text-[var(--color-texto-suave)]"
        />
      </div>

      {abierto && coincidencias.length > 0 && (
        <ul
          id={idLista}
          role="listbox"
          className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-[var(--color-borde)] bg-[var(--color-superficie)] py-1 shadow-xl"
        >
          {coincidencias.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === resaltado}
                onMouseEnter={() => setResaltado(i)}
                onClick={() => elegir(p)}
                className={`w-full cursor-pointer truncate px-3 py-1.5 text-left text-sm ${
                  i === resaltado ? 'bg-[var(--color-acento-suave)]' : ''
                }`}
              >
                {p.nombre}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

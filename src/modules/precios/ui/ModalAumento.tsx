'use client'

import { useEffect, useRef, useState } from 'react'
import { TrendingUp, X } from 'lucide-react'
import { formatearPesos } from '@/shared/ui/formato'
import { motivoParaNoAumentar } from '../domain/aumento-de-proveedor'
import type { VistaDelAumento } from '../application/aumentar-por-proveedor'

/** Lo que la pantalla necesita saber de cada proveedor para ofrecerlo. */
export interface ProveedorParaAumentar {
  id: string
  nombre: string
}

export type RespuestaAumento = { ok: true; vista: VistaDelAumento } | { ok: false; error: string }

/**
 * Cargar el aumento que avisó un proveedor.
 *
 * Se arma en dos pasos y no en uno: primero se calcula y se MUESTRA lo que
 * va a pasar --cuántos artículos, cuánto sube el costo total, tres ejemplos
 * de cómo queda cada precio-- y recién después se aplica. Un aumento mal
 * cargado sobre mil artículos no se arregla a mano, y el error más común es
 * un cero de más.
 */
export function ModalAumento({
  proveedores,
  onCerrar,
  onCalcular,
  onAplicar,
}: {
  proveedores: readonly ProveedorParaAumentar[]
  onCerrar: () => void
  onCalcular: (proveedorId: string, porcentaje: string) => Promise<RespuestaAumento>
  onAplicar: (proveedorId: string, porcentaje: string) => Promise<RespuestaAumento>
}) {
  const [proveedorId, setProveedorId] = useState('')
  const [porcentaje, setPorcentaje] = useState('')
  const [vista, setVista] = useState<VistaDelAumento | null>(null)
  const [aplicado, setAplicado] = useState<VistaDelAumento | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [trabajando, setTrabajando] = useState(false)

  const primerCampo = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    primerCampo.current?.focus()
  }, [])

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  /**
   * Cambiar cualquiera de los dos invalida la cuenta que se había mostrado.
   *
   * Aplicar algo distinto de lo que se vio es exactamente lo que este modal
   * está para evitar.
   */
  function cambiar(que: 'proveedor' | 'porcentaje', valor: string) {
    if (que === 'proveedor') setProveedorId(valor)
    else setPorcentaje(valor)
    setVista(null)
    setError(null)
  }

  const impedimento = proveedorId === '' ? 'Elegí el proveedor.' : motivoParaNoAumentar(porcentaje)

  async function correr(que: 'calcular' | 'aplicar') {
    if (impedimento || trabajando) return
    setError(null)
    setTrabajando(true)
    try {
      const r = await (que === 'calcular' ? onCalcular : onAplicar)(proveedorId, porcentaje)
      if (!r.ok) setError(r.error)
      else if (que === 'calcular') setVista(r.vista)
      else setAplicado(r.vista)
    } catch {
      setError('No se pudo conectar con el servidor. Revisá la red e intentá de nuevo.')
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <TrendingUp size={17} aria-hidden="true" />
              Cargar aumento
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-texto-suave)]">
              Sube el costo de todo lo que se le compra a un proveedor. El precio se recalcula desde
              el margen de cada artículo.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        {aplicado ? (
          <Aplicado vista={aplicado} onCerrar={onCerrar} />
        ) : (
          <div className="flex flex-col gap-4 px-5 py-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--color-texto-suave)]">Proveedor</span>
              <select
                ref={primerCampo}
                value={proveedorId}
                onChange={(e) => cambiar('proveedor', e.target.value)}
                className="h-11 w-full cursor-pointer rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none focus:border-[var(--color-acento)]"
              >
                <option value="">Elegí uno…</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--color-texto-suave)]">
                Cuánto aumenta <span className="font-normal">(en %)</span>
              </span>
              <input
                inputMode="decimal"
                value={porcentaje}
                onChange={(e) => cambiar('porcentaje', e.target.value)}
                placeholder="10"
                className="tabular h-11 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-lg outline-none focus:border-[var(--color-acento)]"
              />
            </label>

            {vista && <VistaPrevia vista={vista} />}

            {(error ?? impedimento) && (
              <p
                role="alert"
                className={
                  error
                    ? 'rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]'
                    : 'text-sm text-[var(--color-texto-suave)]'
                }
              >
                {error ?? impedimento}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onCerrar}
                className="h-11 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm hover:bg-[var(--color-superficie-2)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void correr(vista ? 'aplicar' : 'calcular')}
                disabled={impedimento !== null || trabajando}
                className="h-11 flex-1 cursor-pointer rounded-lg bg-[var(--color-acento)] px-5 text-sm font-semibold text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {trabajando
                  ? 'Calculando…'
                  : vista
                    ? `Aplicar a ${vista.articulos} artículos`
                    : 'Ver qué cambia'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function VistaPrevia({ vista }: { vista: VistaDelAumento }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-[var(--color-superficie-2)] px-4 py-3">
      <p className="text-sm">
        <span className="font-semibold">{vista.articulos}</span> artículos de{' '}
        <span className="font-semibold">{vista.proveedor}</span>, un{' '}
        <span className="font-semibold">{vista.porcentaje}%</span> más caros.
      </p>

      <div className="tabular flex items-baseline justify-between text-sm">
        <span className="text-[var(--color-texto-suave)]">Costo de todo el catálogo</span>
        <span>
          {formatearPesos(vista.costoTotalAntes)}
          <span className="mx-1 text-[var(--color-texto-suave)]">→</span>
          <span className="font-semibold">{formatearPesos(vista.costoTotalDespues)}</span>
        </span>
      </div>

      <ul className="flex flex-col gap-1.5 border-t border-[var(--color-borde)] pt-2">
        {vista.ejemplos.map((e) => (
          <li key={e.codigoInterno} className="text-xs">
            <span className="text-[var(--color-texto-suave)]">{e.nombre}</span>
            <span className="tabular ml-2">
              {formatearPesos(e.efectivoAntes)}
              <span className="mx-1 text-[var(--color-texto-suave)]">→</span>
              <span className="font-semibold text-[var(--color-efectivo)]">
                {formatearPesos(e.efectivoDespues)}
              </span>
            </span>
          </li>
        ))}
      </ul>

      {vista.siguenASuMedidaCerrada > 0 && (
        <p className="text-xs text-[var(--color-texto-suave)]">
          {vista.siguenASuMedidaCerrada} no reciben el aumento directo: su costo sale de una medida
          cerrada (la caja, el rollo) y se recalcula con ella.
        </p>
      )}
      {vista.sinMargen > 0 && (
        <p className="text-xs text-[var(--color-alerta)]">
          {vista.sinMargen} no tienen margen cargado: a esos se les sube el precio en la misma
          proporción que el costo.
        </p>
      )}
    </div>
  )
}

function Aplicado({ vista, onCerrar }: { vista: VistaDelAumento; onCerrar: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
      <p className="text-sm text-[var(--color-texto-suave)]">
        {vista.proveedor} · {vista.porcentaje}%
      </p>
      <p className="tabular text-3xl font-bold text-[var(--color-efectivo)]">
        {vista.articulos} artículos
      </p>
      <p className="text-sm text-[var(--color-texto-suave)]">
        Quedaron con el precio nuevo. Cada uno dejó su renglón en el historial.
      </p>
      <button
        type="button"
        onClick={onCerrar}
        className="mt-2 h-11 cursor-pointer rounded-lg bg-[var(--color-acento)] px-6 text-sm font-semibold text-[var(--color-sobre-acento)]"
      >
        Listo
      </button>
    </div>
  )
}

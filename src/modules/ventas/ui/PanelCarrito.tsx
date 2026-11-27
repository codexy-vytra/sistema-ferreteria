'use client'

import { useState } from 'react'
import { ShoppingCart, Trash2, Undo2, X } from 'lucide-react'
import { formatearPesos } from '@/shared/ui/formato'
import { ContadorCantidad } from '@/shared/ui/ContadorCantidad'
import {
  claveDelRenglon,
  etiquetaDeMotivo,
  subtotal,
  type Devolucion,
  type ItemCarrito,
  type TotalesCarrito,
} from '../domain/carrito'
import { DialogoDevolucion } from './DialogoDevolucion'

/**
 * El carrito de la venta en curso.
 *
 * Se abre desde la barra de arriba y se puede dejar abierto mientras se sigue
 * buscando: en el mostrador la venta se arma de a poco, con el cliente
 * agregando cosas, y cerrar el carrito en cada paso sería pelearse con la
 * herramienta.
 *
 * Muestra los dos totales. "¿Cuánto es en efectivo?" es la pregunta que más se
 * hace, y tenerla respondida antes de que la hagan ahorra una vuelta entera.
 *
 * **Las devoluciones se cargan acá.** Lo que el cliente trae se busca y se
 * agrega como cualquier artículo, y desde su renglón se pasa a devolución:
 * queda en negativo y en rojo. Así un cambio --trae uno roto y se lleva
 * otro-- es una sola operación, y el total dice la diferencia.
 */
export function PanelCarrito({
  items,
  totales,
  abierto,
  onCerrar,
  onCambiarCantidad,
  onSumarCantidad,
  onQuitar,
  onMarcarDevolucion,
  onVaciar,
  onCobrar,
}: {
  items: readonly ItemCarrito[]
  totales: TotalesCarrito
  abierto: boolean
  onCerrar: () => void
  /** Los renglones se nombran por su clave: ver `claveDelRenglon`. */
  onCambiarCantidad: (clave: string, cantidad: number) => void
  onSumarCantidad: (clave: string, delta: number) => void
  onQuitar: (clave: string) => void
  onMarcarDevolucion: (clave: string, devolucion: Devolucion) => void
  onVaciar: () => void
  onCobrar: () => void
}) {
  // El renglón cuyo motivo de devolución se está eligiendo.
  const [devolviendo, setDevolviendo] = useState<ItemCarrito | null>(null)

  if (!abierto) return null

  // Plata que sale: el total se lee distinto y el botón dice otra cosa.
  const devuelve = totales.totalEfectivo.esNegativo()

  return (
    <aside
      aria-label="Carrito de la venta"
      className="flex w-80 shrink-0 flex-col border-l border-[var(--color-borde)] bg-[var(--color-superficie)]"
    >
      <header className="flex h-[var(--alto-encabezado)] shrink-0 items-center gap-2 border-b border-[var(--color-borde)] px-3">
        <ShoppingCart size={17} aria-hidden="true" className="text-[var(--color-efectivo)]" />
        <h2 className="text-sm font-semibold">Venta en curso</h2>
        {totales.renglones > 0 && (
          <span className="tabular text-xs text-[var(--color-texto-suave)]">
            {totales.renglones} {totales.renglones === 1 ? 'ítem' : 'ítems'}
          </span>
        )}
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar el carrito"
          className="ml-auto grid size-8 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </header>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <ShoppingCart size={34} aria-hidden="true" className="text-[var(--color-borde-fuerte)]" />
          <p className="text-sm text-[var(--color-texto-suave)]">
            Todavía no agregaste nada. Buscá un producto y tocá el carrito al final de su fila.
          </p>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {items.map((item) => {
            const clave = claveDelRenglon(item)
            const devuelto = item.devolucion ?? null
            return (
              <li
                key={clave}
                className={`border-b border-[var(--color-borde)]/60 px-3 py-2.5 ${
                  devuelto
                    ? 'border-l-4 border-l-[var(--color-error)] bg-[var(--color-error)]/5'
                    : ''
                }`}
              >
                {devuelto && (
                  <p className="mb-1 flex items-center gap-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--color-error)]">
                    <Undo2 size={12} aria-hidden="true" />
                    Devolución · {etiquetaDeMotivo(devuelto.motivo)}
                  </p>
                )}
                <div className="flex items-start gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm" title={item.nombre}>
                      {item.nombre}
                    </span>
                    <span className="tabular block text-xs text-[var(--color-texto-suave)]">
                      {item.codigoInterno}
                      {item.medida && ` · ${item.medida}`} · {formatearPesos(item.precioEfectivo)}{' '}
                      c/u
                    </span>
                    {devuelto?.detalle && (
                      <span className="block truncate text-xs italic text-[var(--color-texto-suave)]">
                        «{devuelto.detalle}»
                      </span>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => setDevolviendo(item)}
                    aria-label={
                      devuelto
                        ? `Cambiar el motivo de la devolución de ${item.nombre}`
                        : `Pasar ${item.nombre} a devolución`
                    }
                    title={devuelto ? 'Cambiar el motivo' : 'Devolución: el cliente lo trae'}
                    className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-error)] ${
                      devuelto ? 'text-[var(--color-error)]' : 'text-[var(--color-texto-suave)]'
                    }`}
                  >
                    <Undo2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuitar(clave)}
                    aria-label={`Quitar ${item.nombre}`}
                    title="Quitar"
                    className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-error)]"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  {/* El contador dice cuántas, sin signo: en una devolución
                      el menos lo pone el renglón, no el vendedor. */}
                  <ContadorCantidad
                    valor={Math.abs(item.cantidad)}
                    etiqueta={item.nombre}
                    onCambiar={(c) => onCambiarCantidad(clave, c)}
                    onSumar={(d) => onSumarCantidad(clave, d)}
                  />
                  <span
                    className={`tabular text-sm font-semibold ${
                      devuelto ? 'text-[var(--color-error)]' : 'text-[var(--color-efectivo)]'
                    }`}
                  >
                    {formatearPesos(subtotal(item).aString())}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <footer className="shrink-0 border-t border-[var(--color-borde)] p-3">
        <dl className="flex flex-col gap-1 text-sm">
          <div className="flex items-baseline justify-between">
            <dt className="text-[var(--color-texto-suave)]">Total de lista</dt>
            <dd className="tabular text-[var(--color-lista)]">
              {formatearPesos(totales.totalLista.aString())}
            </dd>
          </div>
          <div className="flex items-baseline justify-between">
            <dt className={devuelve ? 'font-medium text-[var(--color-error)]' : 'font-medium'}>
              {devuelve ? 'Se le devuelve en efectivo' : 'Total en efectivo'}
            </dt>
            <dd
              className={`tabular text-xl font-bold ${
                devuelve ? 'text-[var(--color-error)]' : 'text-[var(--color-efectivo)]'
              }`}
            >
              {formatearPesos(totales.totalEfectivo.aString())}
            </dd>
          </div>
          {totales.ahorroEfectivo.esPositivo() && (
            <div className="flex items-baseline justify-between text-xs text-[var(--color-texto-suave)]">
              <dt>Ahorro pagando en efectivo</dt>
              <dd className="tabular">{formatearPesos(totales.ahorroEfectivo.aString())}</dd>
            </div>
          )}
        </dl>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onVaciar}
            disabled={items.length === 0}
            className="h-10 cursor-pointer rounded-lg border border-[var(--color-borde)] px-3 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Vaciar
          </button>
          <button
            type="button"
            onClick={onCobrar}
            disabled={items.length === 0}
            className={`h-10 flex-1 cursor-pointer rounded-lg px-4 text-sm font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 ${
              devuelve ? 'bg-[var(--color-error)]' : 'bg-[var(--color-efectivo)]'
            }`}
          >
            {devuelve ? 'Devolver' : 'Cobrar'}
          </button>
        </div>
      </footer>

      {devolviendo && (
        <DialogoDevolucion
          nombre={devolviendo.nombre}
          inicial={devolviendo.devolucion ?? null}
          onCancelar={() => setDevolviendo(null)}
          onConfirmar={(devolucion) => {
            onMarcarDevolucion(claveDelRenglon(devolviendo), devolucion)
            setDevolviendo(null)
          }}
        />
      )}
    </aside>
  )
}

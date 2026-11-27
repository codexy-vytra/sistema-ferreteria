'use client'

import { Minus, Plus } from 'lucide-react'

/**
 * Contador de cantidad: menos, número editable y más.
 *
 * Las dos formas conviven a propósito. Para una o dos unidades, tocar el más
 * es más rápido que tipear; para quince tarugos, escribir el número es más
 * rápido que tocar quince veces.
 *
 * Vive en `shared` y no en un módulo porque lo usan la tabla de precios y el
 * carrito, que son módulos distintos y no deben conocerse entre sí.
 *
 * Los botones avisan un INCREMENTO y el campo de texto un valor absoluto, y
 * esa distinción no es cosmética: apretar el más tres veces seguidas, que es
 * lo normal en el mostrador, hacía que los tres clics leyeran la misma
 * cantidad vieja —la de antes de que React volviera a dibujar— y el contador
 * quedaba en 1 en vez de 3. Con un incremento, cada clic se aplica sobre el
 * valor real.
 */
export function ContadorCantidad({
  valor,
  etiqueta,
  onCambiar,
  onSumar,
  compacto = false,
}: {
  valor: number
  etiqueta: string
  /** Valor absoluto, para lo que se tipea. */
  onCambiar: (cantidad: number) => void
  /** Incremento, para los botones. */
  onSumar: (delta: number) => void
  compacto?: boolean
}) {
  const alto = compacto ? 'size-6' : 'size-7'

  return (
    <div className="flex items-center rounded-lg border border-[var(--color-borde)]">
      <button
        type="button"
        onClick={() => onSumar(-1)}
        aria-label={`Quitar uno de ${etiqueta}`}
        className={`${alto} grid shrink-0 cursor-pointer place-items-center rounded-l-lg text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-texto)]`}
      >
        <Minus size={13} aria-hidden="true" />
      </button>

      <input
        type="text"
        inputMode="decimal"
        value={valor === 0 ? '' : String(valor)}
        placeholder="0"
        aria-label={`Cantidad de ${etiqueta}`}
        onChange={(e) => {
          // Coma o punto: en Argentina se tipean las dos para los decimales.
          const limpio = e.target.value.replace(',', '.').replace(/[^\d.]/g, '')
          onCambiar(limpio === '' ? 0 : Number(limpio))
        }}
        // Al enfocar se selecciona todo: así se reemplaza la cantidad de un
        // tecleo en vez de tener que borrarla primero.
        onFocus={(e) => e.target.select()}
        className={`tabular ${compacto ? 'h-6 w-9' : 'h-7 w-11'} min-w-0 border-x border-[var(--color-borde)] bg-transparent text-center text-xs outline-none focus:bg-[var(--color-fondo)]`}
      />

      <button
        type="button"
        onClick={() => onSumar(1)}
        aria-label={`Agregar uno de ${etiqueta}`}
        className={`${alto} grid shrink-0 cursor-pointer place-items-center rounded-r-lg text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-texto)]`}
      >
        <Plus size={13} aria-hidden="true" />
      </button>
    </div>
  )
}

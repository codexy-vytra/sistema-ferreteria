/**
 * Cantidades de mercadería.
 *
 * Tres decimales, y no cero, porque el cable se vende por metro y los clavos
 * por kilo. Vive en `shared` porque la usan el carrito de una venta y la lista
 * de faltantes, que son dos módulos distintos y no deben conocerse entre sí.
 */

/** Tope por renglón. Más que esto es casi seguro un error de tipeo. */
export const CANTIDAD_MAXIMA = 99_999

/**
 * Deja una cantidad en un valor usable.
 *
 * Lo negativo y lo que no es número se vuelven cero, que la capa de arriba
 * interpreta como "sacar el renglón": es preferible eso a dejar que un dedazo
 * meta una cantidad imposible.
 */
export function normalizarCantidad(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0
  return Math.min(Math.round(valor * 1000) / 1000, CANTIDAD_MAXIMA)
}

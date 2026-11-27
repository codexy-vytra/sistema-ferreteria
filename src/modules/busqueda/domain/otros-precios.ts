import type { OtroPrecio } from './articulo'

/**
 * Cómo se nombra en el mostrador cada uno de los otros precios.
 *
 * "por caja" y no "×200" cuando la cantidad tiene nombre: lo que se pregunta
 * es cuánto sale la caja, no de cuántas es. El tamaño queda al costado, en
 * chico (ver `detalleDelOtroPrecio`). Sin nombre, la cantidad es el nombre:
 * "por 100". Y lo que se pesa se dice como se dice: "por kg", "por ½ kg".
 */
export function etiquetaDelOtroPrecio(
  p: Pick<OtroPrecio, 'cantidad' | 'unidad' | 'presentacion'>,
): string {
  if (p.presentacion) return `por ${p.presentacion}`
  if (p.unidad === 'KG') {
    const fraccion = FRACCIONES.get(p.cantidad)
    if (p.cantidad === 1) return 'por kg'
    if (fraccion !== undefined) return `por ${fraccion} kg`
    return `por ${numero(p.cantidad)} kg`
  }
  return `por ${numero(p.cantidad)}`
}

/**
 * Lo que va en chico al lado del precio, si hay algo que decir.
 *
 * En la caja, de cuántas es: "×200". En el kilo de arandelas, cuántas
 * entran, que es lo que hace falta para saber si conviene: "≈ 1.800 u".
 */
export function detalleDelOtroPrecio(
  p: Pick<OtroPrecio, 'cantidad' | 'unidad' | 'presentacion' | 'nota'>,
): string | null {
  const partes: string[] = []
  if (p.presentacion && p.unidad === 'UN') partes.push(`×${numero(p.cantidad)}`)
  if (p.nota) partes.push(p.nota)
  return partes.length > 0 ? partes.join(' · ') : null
}

/**
 * En qué orden se muestran: primero lo que se cuenta, de menor a mayor, y
 * después lo que se pesa. Es el orden en que crece lo que se lleva.
 */
export function ordenarOtrosPrecios<T extends Pick<OtroPrecio, 'cantidad' | 'unidad'>>(
  precios: readonly T[],
): T[] {
  return [...precios].sort(
    (a, b) => Number(a.unidad === 'KG') - Number(b.unidad === 'KG') || a.cantidad - b.cantidad,
  )
}

const FRACCIONES = new Map<number, string>([
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
])

const numero = (n: number): string => n.toLocaleString('es-AR', { maximumFractionDigits: 3 })

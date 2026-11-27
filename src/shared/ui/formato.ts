/**
 * Formato de números y fechas para la pantalla.
 *
 * El dinero llega SIEMPRE como string desde el servidor y acá solo se le da
 * formato. No se hace ninguna cuenta: en cuanto se convierte a `number` para
 * operar, se empiezan a perder centavos.
 */

const PESOS = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatearPesos(monto: string): string {
  const n = Number(monto)
  return Number.isFinite(n) ? PESOS.format(n) : '—'
}

const CANTIDAD = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 })

export function formatearCantidad(cantidad: number): string {
  return CANTIDAD.format(cantidad)
}

/** "hace 3 días", "hace 2 meses". Para saber si un costo está viejo de un vistazo. */
export function hace(fecha: Date | string | null): string {
  if (!fecha) return 'sin fecha'
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000)

  if (dias < 1) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 30) return `hace ${dias} días`
  const meses = Math.floor(dias / 30)
  if (meses < 12) return `hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`
  const anios = Math.floor(dias / 365)
  return `hace ${anios} ${anios === 1 ? 'año' : 'años'}`
}

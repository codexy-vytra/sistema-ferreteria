import type { ArticuloBuscable } from './articulo'

/**
 * De dónde sale el costo de un artículo, en palabras.
 *
 * "551 TACO DE NYLON SX 8 x 500 ÷ 500", "su caja ×200 ÷ 20". Es lo mismo que
 * dice la celda en rojo de la planilla --=E1302/20-- pero que se entiende sin
 * ir a buscar qué hay en la fila 1302.
 *
 * El nombre de la medida cerrada se pide afuera (`nombreDe`): el artículo
 * solo sabe su código, y el nombre lo tiene quien tiene el catálogo entero.
 *
 * `null` si el costo se carga a mano.
 */
export function explicarDeDondeSaleElCosto(
  articulo: Pick<ArticuloBuscable, 'costoSaleDe' | 'otrosPrecios'>,
  nombreDe: (codigoInterno: string) => string | undefined,
): string | null {
  const sale = articulo.costoSaleDe
  if (sale === null) return null
  const divisor = `÷ ${sale.divisor.replace('.', ',')}`

  if (sale.codigo !== null) {
    const nombre = nombreDe(sale.codigo)
    return nombre ? `${sale.codigo} ${nombre} ${divisor}` : `${sale.codigo} ${divisor}`
  }
  const caja = articulo.otrosPrecios.find((o) => o.id === sale.cantidadId)
  if (!caja) return `otra cantidad de este artículo ${divisor}`
  return `su ${caja.presentacion ?? 'bulto'} ×${caja.cantidad.toLocaleString('es-AR')} ${divisor}`
}

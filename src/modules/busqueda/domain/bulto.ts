import { Dinero } from '@/shared/dominio/dinero'

/**
 * El precio de la bolsita, cuando la lista solo trae el de a diez.
 *
 * La tornillería se vende de las dos maneras y la planilla anota los dos
 * precios... para la venta, pero no para el costo: ahí solo está el de a
 * diez. Y el costo de la bolsita es justamente el que hace falta para
 * decidir si conviene comprarla.
 *
 * La cuenta es una regla de tres y no admite redondeos intermedios: el costo
 * de la bolsita es el de a diez por las veces que entra una en la otra. Se
 * redondea **una sola vez**, al final, como todo el dinero de la casa.
 *
 * Devuelve `null` cuando no hay bolsita, cuando falta alguno de los dos
 * tamaños o cuando no son positivos: ahí no hay nada que calcular y mostrar
 * un cero sería peor que no mostrar nada.
 */
export function costoDelBulto(
  costo: string | null,
  unidades: number | null,
  unidadesBulto: number | null,
): string | null {
  if (costo === null) return null
  if (unidades === null || unidadesBulto === null) return null
  if (unidades <= 0 || unidadesBulto <= 0) return null
  // Si la bolsita trae lo mismo que la unidad de venta no es otra cosa.
  if (unidades === unidadesBulto) return null

  const base = Dinero.desde(costo)
  if (!base.esPositivo()) return null

  return base
    .multiplicarPor(unidadesBulto / unidades)
    .redondearACosto()
    .aStringCosto()
}

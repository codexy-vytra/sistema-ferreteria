import Decimal from 'decimal.js'
import type { Dinero } from '@/shared/dominio/dinero'

/**
 * Los dos precios, calculados desde el costo y el margen.
 *
 * Es la cuenta que la ferretería tiene hecha en la planilla y que hasta
 * ahora vivía solo ahí:
 *
 *     precio de contado = costo × (1 + margen/100)
 *     precio de lista   = contado × 1,12
 *
 * El margen es distinto por rubro —60, 100, 150— y es el número que el dueño
 * toca cuando quiere cambiar lo que gana. El recargo de lista, en cambio, es
 * uno solo: verificado contra el catálogo, la relación entre los dos precios
 * da 1,12 en 397 de 400 artículos, y las tres que no son redondeo.
 *
 * Va en el dominio y no adentro del importador porque es una regla del
 * negocio: el día que el recargo deje de ser 12%, se cambia acá y cambia en
 * todos lados.
 */

/**
 * Cuánto más caro es el precio de lista que el de contado.
 *
 * Es el 12% que la ferretería carga a quien no paga en efectivo. Dicho al
 * revés —como lo dice la regla de precios— es un descuento del 10,71% sobre
 * el de lista, que es la misma cuenta mirada desde el otro lado.
 */
export const RECARGO_DE_LISTA = '1.12'

export interface PreciosCalculados {
  precioEfectivo: Dinero
  precioLista: Dinero
}

/**
 * El contado y el de lista para un costo y un margen.
 *
 * Los dos se redondean a dos decimales **por separado y al final**, que es
 * la regla de la casa: el redondeo es una decisión explícita y única, no
 * algo que se arrastre de un cálculo al siguiente.
 */
export function preciosDesdeElMargen(costo: Dinero, margenPct: string | number): PreciosCalculados {
  // El porcentaje NO es dinero: `Dinero` guarda dos decimales, y un margen
  // de 81,5 dividido por cien se convertiría en 0,82 en vez de 0,815. La
  // fracción va con la precisión entera y recién el resultado se redondea.
  const fraccion = new Decimal(String(margenPct)).div(100)
  const precioEfectivo = costo.aumentar(fraccion).redondearAPrecio()
  const precioLista = precioEfectivo.multiplicarPor(RECARGO_DE_LISTA).redondearAPrecio()
  return { precioEfectivo, precioLista }
}

/**
 * El margen que explica un precio, para mostrarlo cuando no está guardado.
 *
 * Devuelve `null` cuando la cuenta no da un margen creíble: sin costo no hay
 * de qué sacar porcentaje, y un resultado de más de mil por ciento no es un
 * margen sino un costo mal cargado —un centavo donde iban cien pesos—.
 */
export function margenQueExplica(costo: Dinero, precioEfectivo: Dinero): number | null {
  if (!costo.esPositivo() || !precioEfectivo.esPositivo()) return null

  const margen = (Number(precioEfectivo.aString()) / Number(costo.aString()) - 1) * 100
  if (margen <= 0 || margen > 1000) return null

  // Estos números los puso alguien a mano y son redondos o con un decimal.
  // Deducirlos arrastra el redondeo del precio, así que cuando el resultado
  // roza un entero se lo toma por ese entero: 299,9938 es 300.
  const entero = Math.round(margen)
  return Math.abs(margen - entero) < 0.05 ? entero : Math.round(margen * 100) / 100
}

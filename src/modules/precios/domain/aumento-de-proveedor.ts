import { Decimal } from 'decimal.js'
import type { Dinero } from '@/shared/dominio/dinero'
import { preciosDesdeElMargen } from './desde-el-margen'

/**
 * El aumento que avisa un proveedor.
 *
 * "Bulosur sube todo un 10%" es la forma en que llega la noticia, y hasta
 * ahora había que entrar artículo por artículo. Son proveedores de
 * doscientos y de mil artículos.
 *
 * **Lo que sube es el COSTO.** El proveedor sube lo que nos cobra; lo que
 * cobramos nosotros sale de ahí. Aplicarlo sobre el precio de venta daría
 * casi lo mismo en plata pero dejaría el margen mintiendo, y el margen es lo
 * que después explica el precio.
 *
 * El precio se recalcula desde el margen de cada artículo, uno por uno: no
 * todos ganan lo mismo, y aumentar el precio "un 10%" parejo le cambiaría la
 * ganancia a cada uno de una manera distinta.
 */

/** Lo que hace falta saber de un artículo para aumentarlo. */
export interface ArticuloQueAumenta {
  costo: Dinero
  precioLista: Dinero
  precioEfectivo: Dinero
  /** El porcentaje de ganancia. `null` si nunca se pudo deducir. */
  margenPct: string | null
}

export interface ArticuloAumentado {
  costo: Dinero
  precioLista: Dinero
  precioEfectivo: Dinero
  /**
   * Si el precio salió del margen o de arrastrar el mismo porcentaje.
   *
   * Importa para el informe: los que no tienen margen conviene mirarlos.
   */
  desdeElMargen: boolean
}

/** El tope de lo que se puede aumentar de una sola vez. */
export const AUMENTO_MAXIMO = 100

/**
 * Aplica el aumento a un artículo.
 *
 * Al que no tiene margen se le sube el precio en la misma proporción que el
 * costo. No es lo ideal --el redondeo a precio de venta se pierde-- pero
 * dejarlo sin tocar sería peor: quedaría vendiéndose al precio viejo con el
 * costo nuevo, que es vender perdiendo y sin que nadie se entere.
 */
export function aumentar(articulo: ArticuloQueAumenta, porcentaje: string): ArticuloAumentado {
  // El porcentaje NO es dinero: `Dinero` guarda dos decimales y un 2,5% se
  // volvería 2,50% bien, pero un 0,075% se perdería. La fracción va con la
  // precisión entera de `Decimal` y recién el resultado se redondea.
  const fraccion = new Decimal(porcentaje).div(100)
  const costo = articulo.costo.aumentar(fraccion)

  if (articulo.margenPct !== null) {
    const { precioEfectivo, precioLista } = preciosDesdeElMargen(costo, articulo.margenPct)
    return { costo, precioLista, precioEfectivo, desdeElMargen: true }
  }

  return {
    costo,
    precioLista: articulo.precioLista.aumentar(fraccion).redondearAPrecio(),
    precioEfectivo: articulo.precioEfectivo.aumentar(fraccion).redondearAPrecio(),
    desdeElMargen: false,
  }
}

/**
 * Qué impide cargar el aumento. Devuelve el motivo, o `null` si se puede.
 *
 * Un solo motivo y no una lista, igual que al cobrar: lo que hace falta es
 * saber qué corregir, no un formulario lleno de marcas rojas.
 */
/** Un precio del mismo artículo a otra cantidad: la caja, el kilo. */
export interface OtroPrecioQueAumenta {
  /** `null` cuando la planilla no lo trae. */
  costo: Dinero | null
  precioLista: Dinero
  precioEfectivo: Dinero
}

/**
 * El aumento de un precio a otra cantidad: el mismo porcentaje.
 *
 * La caja y el kilo no tienen un margen propio guardado, así que no hay de
 * dónde recalcularlos. Pero no hace falta: si el proveedor sube todo un 10%,
 * la caja y el kilo suben un 10%. Lo que no puede pasar es que queden
 * quietos, que es lo que pasaba: el de a diez subía y la caja seguía con el
 * precio viejo, más barata por unidad de lo que corresponde.
 */
export function aumentarOtroPrecio(
  precio: OtroPrecioQueAumenta,
  porcentaje: string,
): OtroPrecioQueAumenta {
  const fraccion = new Decimal(porcentaje).div(100)
  return {
    costo: precio.costo === null ? null : precio.costo.aumentar(fraccion),
    precioLista: precio.precioLista.aumentar(fraccion).redondearAPrecio(),
    precioEfectivo: precio.precioEfectivo.aumentar(fraccion).redondearAPrecio(),
  }
}

export function motivoParaNoAumentar(porcentaje: string): string | null {
  const limpio = porcentaje.trim().replace(',', '.')
  if (limpio === '') return 'Escribí el porcentaje.'
  if (!/^\d+(\.\d{1,4})?$/.test(limpio))
    return 'El porcentaje tiene que ser un número, como 10 o 7,5.'

  const valor = new Decimal(limpio)
  if (valor.lessThanOrEqualTo(0)) return 'El aumento tiene que ser mayor que cero.'
  // Un aumento de tres cifras casi siempre es un cero de más. Si de verdad
  // hace falta, se carga en dos veces.
  if (valor.greaterThan(AUMENTO_MAXIMO)) {
    return `Más de ${AUMENTO_MAXIMO}% de una vez no se puede: revisá el número.`
  }
  return null
}

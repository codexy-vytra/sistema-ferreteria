import Decimal from 'decimal.js'
import type { Dinero } from '@/shared/dominio/dinero'

/**
 * El costo que sale de la medida cerrada.
 *
 * En la planilla son las celdas en rojo, con una fórmula como `=E1302/20`:
 * el tornillo por 10 cuesta lo que la caja de 200 dividido por 20; el taco
 * por unidad, la bolsa de 500 dividida por 500; el metro de cable, el rollo
 * de 100 dividido por 100. Lo que se actualiza es la medida cerrada --es lo
 * que figura en la factura-- y el resto se acomoda solo.
 *
 * Se divide el costo del sistema, el mismo que tocan el lápiz, el Excel y el
 * aumento por proveedor. Así un derivado nunca queda con otra cuenta que su
 * medida cerrada.
 */

/** Lo que se necesita de un artículo para recalcularle el precio. */
export interface PreciosDeUnArticulo {
  costo: Dinero
  precioLista: Dinero
  precioEfectivo: Dinero
}

/**
 * El costo del derivado: el de la medida cerrada dividido por el divisor.
 *
 * Se redondea una sola vez, al final, a los cuatro decimales del costo: la
 * bulonería por unidad cuesta centavos, y redondear antes de dividir los
 * comería.
 */
export function costoDesdeLaMedidaCerrada(costoDeLaMedidaCerrada: Dinero, divisor: string): Dinero {
  return costoDeLaMedidaCerrada.dividirPor(new Decimal(divisor)).redondearACosto()
}

/**
 * Los precios nuevos de un artículo cuyo costo cambió por la medida cerrada.
 *
 * **Mantiene su ganancia**: el precio se mueve en la misma proporción que el
 * costo. No se recalcula desde el porcentaje guardado porque en muchos
 * artículos ese porcentaje viene de la planilla con el IVA metido adentro, y
 * recalcular desde él movería precios que nadie pidió mover. La proporción,
 * en cambio, deja el margen exactamente donde estaba.
 *
 * Un artículo que tenía costo cero no tiene proporción de la cual partir:
 * se le pone el costo y el precio queda como estaba, para que lo revise una
 * persona.
 */
export function preciosConElCostoNuevo(
  articulo: PreciosDeUnArticulo,
  costoNuevo: Dinero,
): PreciosDeUnArticulo {
  if (!articulo.costo.esPositivo()) {
    return { ...articulo, costo: costoNuevo }
  }
  const proporcion = costoNuevo.aDecimal().div(articulo.costo.aDecimal())
  return {
    costo: costoNuevo,
    precioLista: articulo.precioLista.multiplicarPor(proporcion).redondearAPrecio(),
    precioEfectivo: articulo.precioEfectivo.multiplicarPor(proporcion).redondearAPrecio(),
  }
}

/**
 * Qué impide que un artículo saque su costo de otro. `null` si se puede.
 *
 * Una sola regla de fondo: **la medida cerrada no puede sacar su costo de
 * otro**. Sin cadenas no hay vueltas --A de B y B de A-- y cada costo
 * derivado está a un solo paso de un número que alguien cargó a mano, que
 * es lo que permite explicarlo.
 */
export function motivoParaNoDerivar(datos: {
  /** El divisor, como se tipeó. */
  divisor: string
  /** Si el artículo es la medida cerrada de sí mismo. */
  esElMismo: boolean
  /** Si la medida cerrada saca, a su vez, su costo de otro. */
  laMedidaCerradaEsDerivada: boolean
  /** Si hay artículos que sacan su costo del que se quiere volver derivado. */
  tieneDerivados: boolean
}): string | null {
  const limpio = datos.divisor.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,4})?$/.test(limpio) || !new Decimal(limpio).greaterThan(0)) {
    return 'El divisor tiene que ser un número mayor que cero, como 20 o 2,5.'
  }
  if (datos.esElMismo) return 'Un artículo no puede sacar el costo de sí mismo.'
  if (datos.laMedidaCerradaEsDerivada) {
    return 'Esa medida cerrada saca su costo de otro: elegí directamente la de origen.'
  }
  if (datos.tieneDerivados) {
    return 'Otros artículos sacan su costo de este: no puede, a su vez, sacarlo de otro.'
  }
  return null
}

/** Cómo se explica de dónde sale un costo: "÷ 20", "÷ 2,5". */
export function explicarDivisor(divisor: string): string {
  return `÷ ${new Decimal(divisor).toDecimalPlaces(4).toString().replace('.', ',')}`
}

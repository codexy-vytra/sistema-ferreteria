import Decimal from 'decimal.js'
import type { Dinero } from '@/shared/dominio/dinero'

/**
 * Cómo cada proveedor llega del precio que factura al costo de la ferretería.
 *
 * Hasta ahora esta cuenta vivía en la cabeza del dueño y se hacía a mano
 * antes de tipear el costo en la planilla. Por eso la planilla se contradice:
 * en unas filas el costo cargado ya tiene el IVA adentro y en otras no, y el
 * mismo margen del 70% aparece como `70` en unas y como `105,7` en otras
 * --que es 1,70 × 1,21--. Escrita acá, la cuenta se hace una sola vez y
 * siempre igual.
 *
 * Son dos pasos, en este orden, porque es el orden de una factura:
 *
 *     costo = precio de factura × (1 − descuento) × (1 + IVA)
 *
 * El descuento se aplica sobre el precio de lista del proveedor y el IVA
 * sobre lo que quedó, no al revés. Valle es el caso que lo muestra: su
 * plataforma publica un precio, la ferretería paga la mitad y sobre esa
 * mitad va el IVA. 0,50 × 1,21 = **0,605**, que es exactamente el número que
 * se usa hoy a mano.
 *
 * Lo que sale de acá NO es el precio de venta: es el costo que después
 * multiplica el margen de ganancia del artículo (`preciosDesdeElMargen`).
 * Esa segunda parte es por artículo y no por proveedor, porque un mismo
 * proveedor vende cosas que se marcan al 60% y otras al 100%.
 */

export interface FormulaDelProveedor {
  /**
   * Lo que el proveedor descuenta de su precio de lista, en porciento.
   *
   * `null` cuando factura su precio sin descuento, que es lo más común.
   * Valle tiene 50; Herracor 5; Fischer 3,5.
   */
  descuentoPct: string | null
  /**
   * El IVA que la factura agrega, en porciento.
   *
   * `null` cuando el costo que se carga ya viene con el IVA adentro --varios
   * proveedores pasan el precio final-- y entonces no hay nada que sumar.
   */
  ivaPct: string | null
}

/** El proveedor que factura su precio tal cual, sin descuento ni IVA aparte. */
export const SIN_FORMULA: FormulaDelProveedor = {
  descuentoPct: null,
  ivaPct: null,
}

/** Más de esto no es un descuento comercial, es un error de tipeo. */
export const DESCUENTO_MAXIMO = 90

/** El IVA argentino: 21% general, 10,5% reducido, 27% para algunos servicios. */
export const IVA_MAXIMO = 50

function fraccion(pct: string | null): Decimal {
  return pct === null ? new Decimal(0) : new Decimal(pct).div(100)
}

/**
 * El número por el que hay que multiplicar el precio de factura.
 *
 * Es un `Decimal` y no un `Dinero` a propósito: un factor no es plata y
 * redondearlo a dos decimales convertiría el 0,605 de Valle en 0,61, que
 * sobre un costo de cien mil pesos son quinientos pesos de diferencia.
 */
export function factorDeLaFormula(formula: FormulaDelProveedor): Decimal {
  const neto = new Decimal(1).minus(fraccion(formula.descuentoPct))
  return neto.times(new Decimal(1).plus(fraccion(formula.ivaPct)))
}

/**
 * El costo de la ferretería a partir de lo que dice la factura.
 *
 * Si el proveedor factura en dólares, la cotización se aplica **primero**:
 * el descuento y el IVA son porcentajes y dan igual en cualquier moneda,
 * pero el costo tiene que quedar en pesos para que el margen lo multiplique.
 */
export function costoDesdeLaFactura(
  costoFactura: Dinero,
  formula: FormulaDelProveedor,
  cotizacion: string | null = null,
): Dinero {
  const enPesos = cotizacion === null ? costoFactura : costoFactura.multiplicarPor(cotizacion)
  return enPesos.multiplicarPor(factorDeLaFormula(formula)).redondearACosto()
}

/**
 * La cuenta al revés: qué precio de factura explica un costo ya cargado.
 *
 * Hace falta para los 7.400 artículos que ya están en el sistema con el
 * costo calculado a mano. Dividiendo se recupera el número que vino en la
 * factura sin tocar un solo precio.
 */
export function facturaDesdeElCosto(
  costo: Dinero,
  formula: FormulaDelProveedor,
  cotizacion: string | null = null,
): Dinero {
  const factor = factorDeLaFormula(formula)
  const enMoneda = cotizacion === null ? costo : costo.dividirPor(cotizacion)
  return enMoneda.dividirPor(factor).redondearACosto()
}

/**
 * La fórmula escrita como cuenta, con la variable adelante.
 *
 * `costo × 1,21`, no "IVA 21%". Es la diferencia entre describir la regla y
 * mostrarla: el dueño viene haciendo esta multiplicación a mano hace años y
 * la reconoce de un vistazo escrita así, con el número por el que multiplica
 * a la vista. De dónde sale ese número lo cuenta `detalleDeLaFormula`.
 */
export function explicarFormula(formula: FormulaDelProveedor): string {
  const factor = factorDeLaFormula(formula)
  if (factor.equals(1)) return 'costo'
  return `costo × ${formatearFactor(factor)}`
}

/**
 * De dónde sale el número por el que se multiplica.
 *
 * Va al lado de la fórmula, en chico: el 0,605 de Valle no se entiende solo,
 * pero "50% de descuento + IVA 21%" lo explica sin que haya que abrir nada.
 * Vacío cuando no hay nada que explicar.
 */
export function detalleDeLaFormula(formula: FormulaDelProveedor): string {
  const partes: string[] = []
  if (formula.descuentoPct !== null)
    partes.push(`${formatearPct(formula.descuentoPct)}% de descuento`)
  if (formula.ivaPct !== null) partes.push(`IVA ${formatearPct(formula.ivaPct)}%`)
  return partes.join(' + ')
}

function formatearPct(pct: string): string {
  return new Decimal(pct).toDecimalPlaces(3).toString().replace('.', ',')
}

function formatearFactor(factor: Decimal): string {
  return factor.toDecimalPlaces(4).toString().replace('.', ',')
}

/** Por qué no se puede guardar esta fórmula, o `null` si está bien. */
export function motivoParaNoGuardarFormula(formula: {
  descuentoPct: string | null
  ivaPct: string | null
}): string | null {
  for (const [valor, nombre, tope] of [
    [formula.descuentoPct, 'descuento', DESCUENTO_MAXIMO],
    [formula.ivaPct, 'IVA', IVA_MAXIMO],
  ] as const) {
    if (valor === null) continue
    if (valor.trim() === '') return `Escribí el ${nombre} o dejalo vacío.`

    let numero: Decimal
    try {
      numero = new Decimal(valor.replace(',', '.'))
    } catch {
      return `El ${nombre} tiene que ser un número.`
    }
    if (!numero.isFinite()) return `El ${nombre} tiene que ser un número.`
    if (numero.isNegative()) return `El ${nombre} no puede ser negativo.`
    if (numero.greaterThan(tope)) return `Un ${nombre} de más de ${tope}% no parece real.`
  }
  return null
}

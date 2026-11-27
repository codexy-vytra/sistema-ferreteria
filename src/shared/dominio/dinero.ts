import Decimal from 'decimal.js'

/**
 * Value object para dinero.
 *
 * Por qué existe en vez de usar `number`: los precios en pesos llegan rápido a
 * valores donde el punto flotante miente. `0.1 + 0.2 !== 0.3` es el ejemplo de
 * manual, pero el caso real de una ferretería es peor: 8.000 artículos a los que
 * se les aplica un markup y un descuento, sumados en un carrito, acumulan
 * centavos de error hasta que el ticket no cierra.
 *
 * Reglas de uso en todo el sistema:
 *
 *  - Adentro del dominio, el dinero es SIEMPRE un `Dinero`, nunca un `number`.
 *  - Al cruzar un borde (JSON, HTTP, base de datos) viaja como STRING.
 *    Serializar un decimal a `number` pierde precisión en silencio: es el bug
 *    clásico de Prisma y la regla de ESLint lo prohíbe.
 *  - Las operaciones no redondean. El redondeo es una decisión explícita y
 *    ocurre una sola vez, al final del cálculo.
 *
 * La clase es inmutable: toda operación devuelve un `Dinero` nuevo.
 */

/** Decimales de un precio de venta. Es lo que se cobra. */
export const DECIMALES_PRECIO = 2

/**
 * Decimales de un costo. Son 4 y no 2 a propósito: en bulonería el costo
 * unitario real es del orden de $0,0375, y redondearlo a $0,04 sobre una compra
 * de 10.000 unidades da una diferencia que se nota.
 */
export const DECIMALES_COSTO = 4

/** Decimales de una cantidad. Son 3 por los metros de cable y los kilos de clavos. */
export const DECIMALES_CANTIDAD = 3

export type ModoRedondeo =
  | 'SIN_REDONDEO'
  /** Half-up: a mitad de camino se sube. Es lo que espera cualquiera que mire un ticket. */
  | 'MAS_CERCANO'
  | 'ARRIBA'
  | 'ABAJO'
  /** Precios psicológicos: el resultado termina en el paso menos uno (1.237 -> 1.299). */
  | 'TERMINACION_9'

/** Lo que se acepta como origen de un Dinero. `number` queda deliberadamente afuera. */
export type ValorDinero = string | Dinero | Decimal

export class DineroInvalidoError extends Error {
  constructor(valor: unknown) {
    super(`Valor de dinero inválido: ${String(valor)}`)
    this.name = 'DineroInvalidoError'
  }
}

export class Dinero {
  private constructor(private readonly valor: Decimal) {}

  // ─────────────────────────── Construcción ───────────────────────────

  static cero(): Dinero {
    return new Dinero(new Decimal(0))
  }

  /**
   * Construye desde string (el formato de transporte), otro Dinero o un Decimal.
   *
   * No acepta `number` a propósito: si un número llegó hasta acá, el error de
   * precisión ya ocurrió antes y esto solo lo escondería. Para convertir un
   * literal del código usá `Dinero.desde('1234.50')`.
   */
  static desde(valor: ValorDinero): Dinero {
    if (valor instanceof Dinero) return valor
    if (valor instanceof Decimal) {
      if (!valor.isFinite()) throw new DineroInvalidoError(valor)
      return new Dinero(valor)
    }

    const limpio = valor.trim()
    if (limpio === '') throw new DineroInvalidoError(valor)

    let d: Decimal
    try {
      d = new Decimal(limpio)
    } catch {
      throw new DineroInvalidoError(valor)
    }
    if (!d.isFinite()) throw new DineroInvalidoError(valor)
    return new Dinero(d)
  }

  /**
   * Convierte un `number` a Dinero. Es la ÚNICA puerta de entrada para números
   * y está pensada para un solo caso: el cliente calcula el carrito en centavos
   * enteros (exactos hasta ~90.000 millones de pesos) y los manda al servidor.
   *
   * Si el número no es un entero seguro, falla en vez de redondear en silencio.
   */
  static desdeCentavos(centavos: number): Dinero {
    if (!Number.isSafeInteger(centavos)) throw new DineroInvalidoError(centavos)
    return new Dinero(new Decimal(centavos).div(100))
  }

  // ─────────────────────────── Aritmética ───────────────────────────

  sumar(otro: ValorDinero): Dinero {
    return new Dinero(this.valor.plus(Dinero.desde(otro).valor))
  }

  restar(otro: ValorDinero): Dinero {
    return new Dinero(this.valor.minus(Dinero.desde(otro).valor))
  }

  /**
   * Multiplica por una cantidad, que NO es dinero (son unidades, metros, kilos).
   * Por eso acepta string o number: una cantidad sí puede venir de un input
   * numérico sin riesgo de arrastrar error monetario.
   */
  multiplicarPor(cantidad: string | number | Decimal): Dinero {
    const factor = new Decimal(cantidad)
    if (!factor.isFinite()) throw new DineroInvalidoError(cantidad)
    return new Dinero(this.valor.times(factor))
  }

  dividirPor(divisor: string | number | Decimal): Dinero {
    const d = new Decimal(divisor)
    if (!d.isFinite() || d.isZero()) throw new DineroInvalidoError(divisor)
    return new Dinero(this.valor.div(d))
  }

  /**
   * Aplica un porcentaje expresado como fracción: 0.45 es 45%.
   * Devuelve SOLO la parte proporcional, no el total.
   */
  porcentaje(fraccion: string | number | Decimal): Dinero {
    return this.multiplicarPor(fraccion)
  }

  /** Suma un porcentaje. `aumentar('0.21')` sobre 1000 da 1210. */
  aumentar(fraccion: string | number | Decimal): Dinero {
    return new Dinero(this.valor.times(new Decimal(1).plus(new Decimal(fraccion))))
  }

  /** Resta un porcentaje. `descontar('0.10')` sobre 1000 da 900. */
  descontar(fraccion: string | number | Decimal): Dinero {
    return new Dinero(this.valor.times(new Decimal(1).minus(new Decimal(fraccion))))
  }

  negar(): Dinero {
    return new Dinero(this.valor.neg())
  }

  valorAbsoluto(): Dinero {
    return new Dinero(this.valor.abs())
  }

  // ─────────────────────────── Redondeo ───────────────────────────

  /** Redondea a 2 decimales con half-up. Es lo que se persiste como precio. */
  redondearAPrecio(): Dinero {
    return new Dinero(this.valor.toDecimalPlaces(DECIMALES_PRECIO, Decimal.ROUND_HALF_UP))
  }

  /** Redondea a 4 decimales con half-up. Es lo que se persiste como costo. */
  redondearACosto(): Dinero {
    return new Dinero(this.valor.toDecimalPlaces(DECIMALES_COSTO, Decimal.ROUND_HALF_UP))
  }

  /**
   * Redondeo comercial al paso configurado: nadie cobra $1.237,43.
   *
   * Se aplica UNA sola vez, al final del cálculo de precios, nunca dentro del
   * carrito. Si se redondeara en cada línea y además en el total, el ticket no
   * cerraría: el total sería distinto de la suma de los subtotales.
   */
  redondearAPaso(paso: ValorDinero, modo: ModoRedondeo): Dinero {
    if (modo === 'SIN_REDONDEO') return this.redondearAPrecio()

    const p = Dinero.desde(paso).valor
    if (p.lessThanOrEqualTo(0)) return this.redondearAPrecio()

    if (modo === 'TERMINACION_9') {
      // Sube al próximo múltiplo del paso y le resta una unidad:
      // con paso 100, 1.237 -> 1.300 -> 1.299.
      //
      // Resta un PESO y no un centavo porque en pesos argentinos los centavos
      // ya no se usan: $1.299 es un precio psicológico, $1.299,99 es ruido.
      // Solo con un paso menor a $1 tiene sentido bajar al centavo.
      const unidad = p.greaterThanOrEqualTo(1) ? new Decimal(1) : new Decimal('0.01')
      const arriba = this.valor.div(p).ceil().times(p)
      return new Dinero(arriba.minus(unidad)).redondearAPrecio()
    }

    const rondas: Record<'MAS_CERCANO' | 'ARRIBA' | 'ABAJO', Decimal.Rounding> = {
      MAS_CERCANO: Decimal.ROUND_HALF_UP,
      ARRIBA: Decimal.ROUND_CEIL,
      ABAJO: Decimal.ROUND_FLOOR,
    }

    const cocienteRedondeado = this.valor.div(p).toDecimalPlaces(0, rondas[modo])
    return new Dinero(cocienteRedondeado.times(p)).redondearAPrecio()
  }

  // ─────────────────────────── Comparación ───────────────────────────

  esCero(): boolean {
    return this.valor.isZero()
  }

  esNegativo(): boolean {
    return this.valor.isNegative() && !this.valor.isZero()
  }

  esPositivo(): boolean {
    return this.valor.isPositive() && !this.valor.isZero()
  }

  esIgualA(otro: ValorDinero): boolean {
    return this.valor.equals(Dinero.desde(otro).valor)
  }

  esMayorQue(otro: ValorDinero): boolean {
    return this.valor.greaterThan(Dinero.desde(otro).valor)
  }

  esMenorQue(otro: ValorDinero): boolean {
    return this.valor.lessThan(Dinero.desde(otro).valor)
  }

  esMayorOIgualQue(otro: ValorDinero): boolean {
    return this.valor.greaterThanOrEqualTo(Dinero.desde(otro).valor)
  }

  comparar(otro: ValorDinero): -1 | 0 | 1 {
    return this.valor.comparedTo(Dinero.desde(otro).valor) as -1 | 0 | 1
  }

  // ─────────────────────────── Salida ───────────────────────────

  /**
   * Representación canónica para persistir y transportar: string con 2 decimales.
   * Es lo que viaja en los DTOs y lo que se escribe en las columnas Decimal(14,2).
   */
  aString(): string {
    return this.redondearAPrecio().valor.toFixed(DECIMALES_PRECIO)
  }

  /** Igual que `aString()` pero con los 4 decimales de un costo. */
  aStringCosto(): string {
    return this.redondearACosto().valor.toFixed(DECIMALES_COSTO)
  }

  /** Valor exacto sin redondear, para encadenar cálculos sin pérdida. */
  aStringExacto(): string {
    return this.valor.toFixed()
  }

  /**
   * Centavos enteros. Es el formato con el que el cliente calcula el carrito:
   * exacto, rápido y sin traer decimal.js al bundle del navegador.
   */
  aCentavos(): number {
    return this.redondearAPrecio().valor.times(100).toNumber()
  }

  /** Escapa a Decimal cuando hay que entregárselo a Prisma. Solo en infrastructure. */
  aDecimal(): Decimal {
    return this.valor
  }

  toJSON(): string {
    return this.aString()
  }

  toString(): string {
    return this.aString()
  }
}

/**
 * Suma una lista de importes. Existe como función aparte porque sumar con
 * `reduce` y un acumulador suelto es justo donde se cuela un `number`.
 */
export function sumarDinero(importes: readonly ValorDinero[]): Dinero {
  return importes.reduce<Dinero>((acc, x) => acc.sumar(x), Dinero.cero())
}

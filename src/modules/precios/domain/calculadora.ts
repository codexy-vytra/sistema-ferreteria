import { Dinero, type ModoRedondeo } from '@/shared/dominio/dinero'

/**
 * Motor de precios.
 *
 * Es una función pura, sin I/O: recibe el costo o el precio de lista y los
 * parámetros de una regla, y devuelve los precios más la traza de cómo se
 * llegó a ellos.
 *
 * Las trazas no son un lujo: la pantalla de configuración las muestra, y son
 * lo que permite validar una fórmula sin leer código. "¿Por qué este producto
 * sale $1.760?" se responde mirando el renglón, no abriendo el repositorio.
 */

export interface ParametrosRegla {
  /** Del costo al precio de lista. Fracción: 0.45 es 45%. */
  markupPct: string
  /** IVA a sumar al costo. 0 si los costos ya vienen con IVA. */
  ivaPct: string
  /** Del precio de lista al de efectivo. Fracción: 0.1071 es 10,71%. */
  descuentoEfectivoPct: string
  /** Importe fijo que se suma al final, antes de redondear. */
  recargoFijo: string
  modoRedondeo: ModoRedondeo
  pasoRedondeoLista: string
  pasoRedondeoEfectivo: string
}

export interface PreciosCalculados {
  precioLista: Dinero
  precioEfectivo: Dinero
  /** Cómo se llegó a cada número, en orden. Se muestra tal cual en la UI. */
  trazas: string[]
}

const pct = (fraccion: string): string => {
  const n = Number(fraccion) * 100
  return `${Number.isInteger(n) ? n : n.toFixed(2)}%`
}

/**
 * Calcula el precio de lista a partir del costo, y el de efectivo a partir
 * del de lista.
 *
 * Es el camino completo, el que se usa cuando llega una lista de proveedor con
 * costos nuevos.
 */
export function calcularDesdeCosto(costo: Dinero, regla: ParametrosRegla): PreciosCalculados {
  const trazas: string[] = [`costo ${costo.aStringCosto()}`]

  let base = costo
  if (Number(regla.ivaPct) !== 0) {
    base = base.aumentar(regla.ivaPct)
    trazas.push(`+ IVA ${pct(regla.ivaPct)} = ${base.aString()}`)
  }

  if (Number(regla.markupPct) !== 0) {
    base = base.aumentar(regla.markupPct)
    trazas.push(`+ markup ${pct(regla.markupPct)} = ${base.aString()}`)
  }

  if (Number(regla.recargoFijo) !== 0) {
    base = base.sumar(regla.recargoFijo)
    trazas.push(`+ recargo fijo ${Dinero.desde(regla.recargoFijo).aString()} = ${base.aString()}`)
  }

  const precioLista = base.redondearAPaso(regla.pasoRedondeoLista, regla.modoRedondeo)
  if (!precioLista.esIgualA(base)) {
    trazas.push(
      `redondeo a ${Dinero.desde(regla.pasoRedondeoLista).aString()} = ${precioLista.aString()}`,
    )
  }
  trazas.push(`PRECIO DE LISTA ${precioLista.aString()}`)

  const { precioEfectivo, trazas: trazasEfectivo } = calcularEfectivo(precioLista, regla)
  return {
    precioLista,
    precioEfectivo,
    trazas: [...trazas, ...trazasEfectivo],
  }
}

/**
 * Calcula solo el precio de efectivo, a partir de uno de lista que ya existe.
 *
 * Es el camino que se usa hoy: la planilla de la ferretería trae el precio de
 * lista cargado a mano, y el de contado se deriva de él. El camino desde el
 * costo entra cuando se empiecen a importar listas de proveedores.
 */
export function calcularEfectivo(
  precioLista: Dinero,
  regla: ParametrosRegla,
): { precioEfectivo: Dinero; trazas: string[] } {
  const trazas: string[] = []

  const conDescuento = precioLista.descontar(regla.descuentoEfectivoPct)
  if (Number(regla.descuentoEfectivoPct) !== 0) {
    trazas.push(
      `lista ${precioLista.aString()} − ${pct(regla.descuentoEfectivoPct)} = ${conDescuento.aString()}`,
    )
  }

  const precioEfectivo = conDescuento.redondearAPaso(regla.pasoRedondeoEfectivo, regla.modoRedondeo)
  if (!precioEfectivo.esIgualA(conDescuento)) {
    trazas.push(
      `redondeo a ${Dinero.desde(regla.pasoRedondeoEfectivo).aString()} = ${precioEfectivo.aString()}`,
    )
  }
  trazas.push(`PRECIO EN EFECTIVO ${precioEfectivo.aString()}`)

  return { precioEfectivo, trazas }
}

/**
 * El descuento que reproduce exactamente lo que la ferretería cobra hoy.
 *
 * En la planilla, el precio de lista es el de contado multiplicado por 1,12,
 * sin una sola excepción en las 7.288 filas que tienen los dos precios. Visto
 * al revés, el contado es el de lista dividido 1,12, que es un descuento del
 * 10,714285…%, no del 10% redondo.
 *
 * La diferencia entre uno y otro es de unos $714 sobre un artículo de $100.000,
 * así que no da lo mismo. Se deja el valor exacto como punto de partida para no
 * cambiarle los precios al negocio sin que nadie lo decida.
 */
export const DESCUENTO_EFECTIVO_SEGUN_PLANILLA = '0.1071428571428571'

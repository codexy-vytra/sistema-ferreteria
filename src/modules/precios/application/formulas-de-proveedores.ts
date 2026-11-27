import {
  detalleDeLaFormula,
  explicarFormula,
  factorDeLaFormula,
  motivoParaNoGuardarFormula,
  type FormulaDelProveedor,
} from '../domain/formula-del-proveedor'

/**
 * El resumen de cómo cada proveedor calcula su costo, y cómo se corrige.
 *
 * Es la pantalla que contesta "¿por qué este artículo cuesta esto?" sin
 * abrir la planilla. Cada renglón es un proveedor con su cuenta escrita:
 * cuánto descuenta, qué IVA agrega y en cuánto queda el factor --que es el
 * número que el dueño ya tiene en la cabeza--.
 *
 * Mirarla también sirve para encontrar lo que falta: un proveedor con
 * novecientos artículos y sin fórmula es alguien a quien se le viene
 * haciendo la cuenta a mano, uno por uno.
 */

export interface ProveedorConFormula {
  id: string
  nombre: string
  articulos: number
  descuentoPct: string | null
  ivaPct: string | null
  /** A cuántos pesos se le paga el dólar, si factura en dólares. */
  cotizacion: string | null
  /** Cuántos de sus artículos están facturados en dólares. */
  enDolares: number
}

export interface RepoFormulas {
  todas(): Promise<ProveedorConFormula[]>
  guardar(proveedorId: string, formula: FormulaDelProveedor): Promise<void>
}

/** Un renglón del resumen, con la cuenta ya escrita para mostrar. */
export interface FormulaListada extends ProveedorConFormula {
  /** La cuenta: "costo × 0,605". */
  explicacion: string
  /** De dónde sale ese número: "50% de descuento + IVA 21%". */
  detalle: string
  /** El multiplicador, como string para que no se pierda precisión. */
  factor: string
  tieneFormula: boolean
}

export type ResultadoFormula = { ok: true } | { ok: false; error: string }

/**
 * Todos los proveedores que tienen artículos, con su fórmula.
 *
 * Ordenados por cuántos artículos manejan: el que más pesa es el que más
 * conviene tener bien cargado, y es el primero que hay que mirar.
 */
export async function listarFormulas(repo: RepoFormulas): Promise<FormulaListada[]> {
  const proveedores = await repo.todas()
  return proveedores
    .filter((p) => p.articulos > 0)
    .map((p) => {
      const formula: FormulaDelProveedor = {
        descuentoPct: p.descuentoPct,
        ivaPct: p.ivaPct,
      }
      return {
        ...p,
        explicacion: explicarFormula(formula),
        detalle: detalleDeLaFormula(formula),
        factor: factorDeLaFormula(formula).toDecimalPlaces(6).toString(),
        tieneFormula: p.descuentoPct !== null || p.ivaPct !== null,
      }
    })
    .sort((a, b) => b.articulos - a.articulos || a.nombre.localeCompare(b.nombre, 'es'))
}

/**
 * Guarda la fórmula de un proveedor.
 *
 * No recalcula ningún precio: deja anotada la cuenta para la próxima vez que
 * se cargue un costo o un aumento. Mover mil precios es una decisión aparte
 * y se toma mirando una previsualización, no al guardar un formulario.
 */
export async function guardarFormula(
  repo: RepoFormulas,
  datos: {
    proveedorId: string
    descuentoPct: string | null
    ivaPct: string | null
  },
): Promise<ResultadoFormula> {
  const formula: FormulaDelProveedor = {
    descuentoPct: normalizar(datos.descuentoPct),
    ivaPct: normalizar(datos.ivaPct),
  }

  const motivo = motivoParaNoGuardarFormula(formula)
  if (motivo !== null) return { ok: false, error: motivo }

  await repo.guardar(datos.proveedorId, formula)
  return { ok: true }
}

/**
 * Deja el porcentaje listo para guardar, o `null` si no hay nada.
 *
 * El campo vacío y el cero son cosas distintas: vacío es "este proveedor no
 * agrega IVA al costo que se carga" y cero sería un IVA del 0%, que daría
 * el mismo factor pero diría otra cosa en la pantalla. Vacío gana.
 */
function normalizar(valor: string | null): string | null {
  if (valor === null) return null
  const limpio = valor.trim().replace(',', '.')
  return limpio === '' ? null : limpio
}

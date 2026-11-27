/**
 * Cómo se ve el stock de un artículo: con qué urgencia hay que reponerlo.
 *
 * La ferretería no tiene un número mágico que sirva para todo. De una bolsa
 * de cemento quedarse con veinte es normal y de un inodoro es muchísimo, así
 * que **el umbral lo pone cada artículo** en su mínimo para pedir. Lo único
 * que esta función decide es cómo se traduce ese número a un color.
 *
 * Son cuatro estados y no tres porque "no controla stock" no es lo mismo que
 * "tiene cero". El primero es un artículo que se vende a granel o que nunca
 * se contó; el segundo es uno que se terminó. Mostrar "0" en los dos haría
 * que el vendedor le diga a un cliente que no hay algo que sí hay.
 */
export type EstadoDelStock = 'sin-control' | 'agotado' | 'a-pedir' | 'normal'

export interface Existencia {
  stock: number
  /** Desde cuántas unidades hay que volver a pedirlo. */
  stockMinimo: number
  /** `false` en lo que se vende a granel o no se cuenta. */
  controlaStock: boolean
}

/**
 * El mínimo que se usa cuando el artículo no tiene uno propio.
 *
 * Mientras el stock se va cargando, casi todos los artículos tienen el
 * mínimo en cero, y con cero nada avisaría nunca. Uno es el umbral más
 * conservador que sigue sirviendo: avisa cuando queda la última.
 */
export const MINIMO_POR_DEFECTO = 1

export function estadoDelStock({ stock, stockMinimo, controlaStock }: Existencia): EstadoDelStock {
  if (!controlaStock) return 'sin-control'
  if (stock <= 0) return 'agotado'
  // El mínimo es "desde acá hay que pedir", así que estar justo en el mínimo
  // ya es tener que pedir. Si quedan veinte bolsas y el mínimo son veinte,
  // es el momento de anotarlas, no el de esperar a que queden diecinueve.
  return stock <= Math.max(stockMinimo, MINIMO_POR_DEFECTO) ? 'a-pedir' : 'normal'
}

/**
 * Si al descontar esta venta el artículo cruza su mínimo.
 *
 * Es la pregunta que dispara la nota automática al proveedor, y se hace con
 * el antes y el después para que avise **una sola vez**: la venta que lo
 * deja justo en veinte anota, y las siguientes, que lo encuentran ya por
 * debajo, no vuelven a anotar.
 */
export function recienCruzaElMinimo(antes: Existencia, stockDespues: number): boolean {
  if (!antes.controlaStock) return false
  const estabaBien = estadoDelStock(antes) === 'normal'
  const quedaParaPedir = estadoDelStock({ ...antes, stock: stockDespues }) !== 'normal'
  return estabaBien && quedaParaPedir
}

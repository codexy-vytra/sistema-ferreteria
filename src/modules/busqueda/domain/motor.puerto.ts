import type { ArticuloBuscable } from './articulo'

/**
 * El contrato de un motor de búsqueda.
 *
 * Existe para que la pantalla de mostrador no sepa con qué está buscando. Hoy
 * es MiniSearch corriendo en el navegador; si mañana el catálogo crece y hay
 * que pasar a buscar en el servidor, se cambia la implementación y la interfaz
 * sigue igual.
 */

export interface ResultadoBusqueda {
  producto: ArticuloBuscable
  /** Por qué entró. Se usa para ordenar y para explicar el resultado. */
  motivo: MotivoCoincidencia
  score: number
}

export type MotivoCoincidencia =
  | 'codigo_exacto'
  | 'codigo_parcial'
  | 'nombre_desde_el_principio'
  | 'nombre_parcial'
  | 'aproximado'

export interface OpcionesBusqueda {
  limite?: number
  /** Si es false, los productos dados de baja no aparecen. */
  incluirInactivos?: boolean
}

export interface MotorBusqueda {
  indexar(productos: readonly ArticuloBuscable[]): void
  /**
   * Lo mismo que `indexar`, pero de a tandas, sin trabar la pantalla.
   *
   * Indexar siete mil artículos de una son un par de décimas de segundo con
   * la pantalla congelada: si en ese momento alguien está haciendo scroll, se
   * nota. Entre tanda y tanda se le devuelve el control al navegador.
   *
   * Mientras tanto se sigue buscando en lo que había: el índice nuevo
   * reemplaza al viejo recién cuando está completo, nunca a medio armar.
   */
  indexarSinTrabar(productos: readonly ArticuloBuscable[]): Promise<void>
  /**
   * Deja un artículo al día sin rearmar el índice.
   *
   * Editar un precio no puede costar lo mismo que cargar el catálogo. Con
   * 7.400 artículos, rearmar el índice son unas décimas de segundo y volver
   * a bajarlo del servidor son varios segundos: corrigiendo veinte precios
   * seguidos, la diferencia es entre trabajar y esperar.
   */
  actualizar(producto: ArticuloBuscable): void
  buscar(consulta: string, opciones?: OpcionesBusqueda): ResultadoBusqueda[]
  /** Cuántos productos tiene indexados. Para mostrar estado en la interfaz. */
  readonly cantidadIndexada: number
}

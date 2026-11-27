import type { Snapshot } from '@/modules/catalogo/contratos'

export interface RepoCatalogo {
  /**
   * Catálogo completo para que el navegador busque sin ir al servidor.
   *
   * `conCostos` decide si los costos viajan. No es una opción de presentación:
   * es el control de acceso. A quien no tiene permiso, el dato no se le manda.
   *
   * Con `primeros`, solo el principio de la lista: lo que se ve al entrar,
   * para mostrar algo mientras llega el resto.
   */
  snapshot(conCostos: boolean, opciones?: { primeros?: number }): Promise<Snapshot>
  /** De qué versión es el catálogo, sin leerlo entero. */
  version(): Promise<VersionDelCatalogo>
}

/**
 * La versión del catálogo: alcanza para saber si cambió algo.
 *
 * Se apoya en el `rev`, que lo asigna la base en cada escritura de un
 * producto, de sus otros precios o de su proveedor (los triggers). Por eso
 * no puede quedar viejo: no hay forma de cambiar algo que se ve en la lista
 * sin que suba.
 */
export interface VersionDelCatalogo {
  /** El `rev` más alto, contando los dados de baja: una baja también es un cambio. */
  rev: string
  /** Cuántos productos vigentes. Cubre lo único que el rev no ve: un borrado físico. */
  total: number
}

/**
 * La etiqueta HTTP (ETag) de una versión del catálogo.
 *
 * Lleva si incluye costos porque es otra respuesta: el catálogo del dueño y
 * el del vendedor no son intercambiables aunque sean de la misma versión.
 * Débil (`W/`) porque la respuesta se comprime y se rearma: lo que se
 * garantiza es que dice lo mismo, no que sea el mismo byte a byte.
 */
export function etiquetaDeVersion(version: VersionDelCatalogo, conCostos: boolean): string {
  return `W/"${version.rev}-${version.total}-${conCostos ? 'c' : 's'}"`
}

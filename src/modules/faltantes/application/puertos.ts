import type {
  AnotarFaltante,
  EstadoFaltante,
  GrupoDeProveedor,
  ProveedorElegible,
} from '@/modules/faltantes/contratos'

/**
 * Lo que hace falta del mundo exterior para manejar la lista de faltantes.
 */
export interface RepoFaltantes {
  /**
   * Anota un faltante.
   *
   * Si ese mismo producto ya está anotado para ese mismo proveedor y sigue
   * **por pedir**, SUMA la cantidad en vez de dejar dos renglones. Es lo que
   * se hace en el papel, y tiene que ser atómico: dos cajas anotando el mismo
   * artículo a la vez no pueden dejar dos líneas.
   */
  anotar(datos: AnotarFaltante, usuarioId: string): Promise<void>

  /** La lista entera, agrupada por proveedor. */
  listar(opciones: { soloAbiertos: boolean }): Promise<GrupoDeProveedor[]>

  cambiarEstado(id: string, estado: EstadoFaltante): Promise<void>
  cambiarCantidad(id: string, cantidad: number): Promise<void>
  borrar(id: string): Promise<void>

  estadoDe(id: string): Promise<EstadoFaltante | null>

  /** Para el selector de proveedor al anotar. */
  proveedores(): Promise<ProveedorElegible[]>
  /** El proveedor principal de un producto, para proponerlo ya elegido. */
  proveedorSugerido(codigoInterno: string): Promise<string | null>
}

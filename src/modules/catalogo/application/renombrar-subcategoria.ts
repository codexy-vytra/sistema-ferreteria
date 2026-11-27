import type { RenombreSubcategoria } from '@/modules/catalogo/contratos'

/**
 * Lo que hace falta del mundo exterior para renombrar una sección.
 */
export interface RepoSubcategorias {
  /** Cuántos artículos están en esa sección. Cero significa que no existe. */
  contar(subcategoria: string): Promise<number>
  /**
   * Renombra la sección en todos sus artículos y devuelve cuántos cambió.
   *
   * Tiene que ser una sola sentencia: son cientos de filas y el trigger de
   * `rev` versiona cada una.
   */
  renombrar(anterior: string, nueva: string): Promise<number>
}

export class SubcategoriaInexistenteError extends Error {
  constructor(nombre: string) {
    super(`No hay ninguna sección que se llame "${nombre}"`)
    this.name = 'SubcategoriaInexistenteError'
  }
}

/**
 * Caso de uso: renombrar una sección de la lista.
 *
 * Renombrar a un nombre que ya existe **funde las dos secciones**, y eso es
 * deliberado: es la forma de arreglar "CINTA AISLANTE" y "CINTAS AISLANTES",
 * que son la misma cosa escrita de dos maneras. La pantalla avisa cuántos
 * artículos quedan en la sección resultante, que es la señal de que se
 * fundieron.
 */
export async function renombrarSubcategoria(
  renombre: RenombreSubcategoria,
  deps: { repo: RepoSubcategorias },
): Promise<{ afectados: number; nueva: string }> {
  const { anterior, nueva } = renombre

  if (anterior === nueva) return { afectados: 0, nueva }

  const existentes = await deps.repo.contar(anterior)
  if (existentes === 0) throw new SubcategoriaInexistenteError(anterior)

  const afectados = await deps.repo.renombrar(anterior, nueva)
  return { afectados, nueva }
}

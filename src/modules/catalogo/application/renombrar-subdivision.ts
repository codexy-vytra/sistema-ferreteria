import type { RenombreSubdivision } from '@/modules/catalogo/contratos'

/**
 * Lo que hace falta del mundo exterior para renombrar una subsección.
 *
 * Todo lleva la sección a la que pertenece. La subdivisión no es única por
 * sí sola: "1/8" existe abajo de TORNILLOS y abajo de MECHAS, y son dos cosas
 * distintas. Renombrar sin acotar por sección cambiaría las dos.
 */
export interface RepoSubdivisiones {
  /** Cuántos artículos tiene esa subsección. Cero significa que no existe. */
  contar(subcategoria: string | null, subdivision: string): Promise<number>
  /**
   * Renombra la subsección en todos sus artículos y devuelve cuántos cambió.
   *
   * Tiene que ser una sola sentencia: el trigger de `rev` versiona cada fila
   * y hacerlo de a una se pasaría del tiempo de la transacción.
   */
  renombrar(subcategoria: string | null, anterior: string, nueva: string): Promise<number>
}

export class SubdivisionInexistenteError extends Error {
  constructor(nombre: string) {
    super(`No hay ninguna subsección que se llame "${nombre}"`)
    this.name = 'SubdivisionInexistenteError'
  }
}

/**
 * Caso de uso: renombrar una subsección de la lista.
 *
 * Igual que con las secciones, renombrar a un nombre que ya existe **funde
 * las dos subsecciones**. Acá pasa seguido: la planilla separa el mismo
 * calibre en dos tandas y las escribe distinto, "#1/8" en una y "1/8" en la
 * otra.
 *
 * Solo se puede renombrar lo que la planilla marcó y quedó guardado. Las
 * subsecciones que la lista deduce de los nombres no existen en ningún lado
 * —se recalculan en cada pantalla—, así que la pantalla ni siquiera les
 * ofrece el lápiz.
 */
export async function renombrarSubdivision(
  renombre: RenombreSubdivision,
  deps: { repo: RepoSubdivisiones },
): Promise<{ afectados: number; nueva: string }> {
  const { subcategoria, anterior, nueva } = renombre

  if (anterior === nueva) return { afectados: 0, nueva }

  const existentes = await deps.repo.contar(subcategoria, anterior)
  if (existentes === 0) throw new SubdivisionInexistenteError(anterior)

  const afectados = await deps.repo.renombrar(subcategoria, anterior, nueva)
  return { afectados, nueva }
}

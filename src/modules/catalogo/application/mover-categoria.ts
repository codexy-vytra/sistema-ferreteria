import { moverBloque, type NuevoOrden, type Ordenable } from '@/shared/dominio/orden-de-la-lista'

/**
 * Lo que hace falta del mundo exterior para mover una categoría de lugar.
 */
export interface RepoOrdenDeLaLista {
  /** El catálogo entero, en el orden en que se ve, con su categoría. */
  todos(): Promise<(Ordenable & { subcategoria: string | null })[]>
  /** Escribe el orden nuevo. Devuelve cuántos cambió. */
  reordenar(nuevos: readonly NuevoOrden[]): Promise<number>
}

export class CategoriaInexistenteError extends Error {
  constructor(nombre: string) {
    super(`No hay ninguna categoría que se llame "${nombre}"`)
    this.name = 'CategoriaInexistenteError'
  }
}

/**
 * Caso de uso: correr una categoría a otro lugar de la lista.
 *
 * Es lo que faltaba para poder acomodar la lista sin pedirle nada a nadie:
 * se podía renombrar una categoría y cambiarle los artículos, pero no
 * moverla, porque el orden salía del código y el código no se toca.
 *
 * Una categoría puede estar partida en varios tramos —la planilla repite el
 * mismo nombre más abajo— y al moverla se juntan todos. Es lo que uno espera
 * al mover algo: queda en un solo lugar.
 */
export async function moverCategoria(
  categoria: string,
  /** El nombre de la categoría delante de la cual va. `null` la manda al final. */
  antesDe: string | null,
  deps: { repo: RepoOrdenDeLaLista },
): Promise<number> {
  const todos = await deps.repo.todos()

  const bloque = todos.filter((a) => a.subcategoria === categoria)
  if (bloque.length === 0) throw new CategoriaInexistenteError(categoria)

  // El destino es el PRIMER artículo de esa categoría: moverla "antes de
  // CINTAS" es ponerla delante del primer renglón de CINTAS.
  let destino: string | null = null
  if (antesDe !== null) {
    const primero = todos.find((a) => a.subcategoria === antesDe)
    if (!primero) throw new CategoriaInexistenteError(antesDe)
    destino = primero.id
  }

  const nuevos = moverBloque(
    todos,
    bloque.map((a) => a.id),
    destino,
  )
  if (nuevos.length === 0) return 0

  return deps.repo.reordenar(nuevos)
}

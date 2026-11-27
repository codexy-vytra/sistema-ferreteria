import type { AlcanceDeOrganizacion, Organizacion } from '@/modules/catalogo/contratos'

/** Lo mínimo que hace falta de un artículo para ubicarlo en la lista. */
export interface ArticuloUbicable {
  id: string
  codigoInterno: string
  subcategoria: string | null
  subdivision: string | null
}

export interface RepoOrganizacion {
  /**
   * Los artículos de la sección a la que pertenece ese código, **en el orden
   * de la lista**, y el artículo mismo.
   *
   * Vienen todos y no solo los que se van a mover porque el alcance
   * "desde acá" necesita saber dónde está parado uno dentro de la sección, y
   * eso no se puede preguntar de a un artículo.
   */
  deLaSeccion(codigoInterno: string): Promise<ArticuloUbicable[]>
  /** Escribe la categoría y la subcategoría. Devuelve cuántos cambió. */
  mover(
    ids: readonly string[],
    categoria: string | null,
    subcategoria: string | null,
  ): Promise<number>
}

export class ArticuloInexistenteError extends Error {
  constructor(codigoInterno: string) {
    super(`No existe ningún artículo con el código ${codigoInterno}`)
    this.name = 'ArticuloInexistenteError'
  }
}

/**
 * Qué artículos toca cada alcance.
 *
 * Es una función pura y está separada del caso de uso para poder probar la
 * parte que importa —qué se mueve y qué no— sin una base de por medio. Un
 * alcance mal calculado mueve doscientos artículos de golpe.
 */
export function aQuienesAlcanza(
  deLaSeccion: readonly ArticuloUbicable[],
  codigoInterno: string,
  alcance: AlcanceDeOrganizacion,
): ArticuloUbicable[] {
  const donde = deLaSeccion.findIndex((a) => a.codigoInterno === codigoInterno)
  if (donde === -1) return []

  const elegido = deLaSeccion[donde]!

  switch (alcance) {
    case 'UNO':
      return [elegido]

    // Desde este artículo hasta el final de la sección. Es la operación de
    // correr dónde empieza una categoría: parado en el primer artículo del
    // rubro nuevo, todo lo que sigue se va con él.
    case 'DESDE_ACA':
      return deLaSeccion.slice(donde)

    case 'SUBCATEGORIA':
      return deLaSeccion.filter((a) => a.subdivision === elegido.subdivision)

    case 'CATEGORIA':
      return [...deLaSeccion]
  }
}

/**
 * Caso de uso: acomodar la lista a mano.
 *
 * Una sola operación para crear, mover, sacar y correr el comienzo de una
 * categoría. El dueño conoce su mercadería y va más rápido tocando la lista
 * que explicando qué cambiar; esto es lo que se lo permite.
 */
export async function organizarLista(
  datos: Organizacion,
  deps: { repo: RepoOrganizacion },
): Promise<number> {
  const deLaSeccion = await deps.repo.deLaSeccion(datos.codigoInterno)
  if (deLaSeccion.length === 0) throw new ArticuloInexistenteError(datos.codigoInterno)

  const alcanzados = aQuienesAlcanza(deLaSeccion, datos.codigoInterno, datos.alcance)
  if (alcanzados.length === 0) throw new ArticuloInexistenteError(datos.codigoInterno)

  // Los que ya están donde se los quiere poner no se tocan: escribirlos
  // igual les subiría el `rev` y las otras dos PCs se bajarían un delta que
  // no cambia nada.
  const aMover = alcanzados.filter(
    (a) => a.subcategoria !== datos.categoria || a.subdivision !== datos.subcategoria,
  )
  if (aMover.length === 0) return 0

  return deps.repo.mover(
    aMover.map((a) => a.id),
    datos.categoria,
    datos.subcategoria,
  )
}

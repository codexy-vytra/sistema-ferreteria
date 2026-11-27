/**
 * Mover un bloque de artículos a otro lugar de la lista.
 *
 * Hasta acá el orden salía del código, así que una categoría no era una cosa
 * que se pudiera mover: era una etiqueta sobre un tramo de códigos
 * consecutivos. Y el código no se puede renumerar —es la identidad, lo usa la
 * búsqueda, el carrito y cada venta vieja—, así que el orden tuvo que pasar a
 * ser un dato aparte.
 *
 * Los valores se reparten **de a mil**. El hueco no es capricho: moviendo un
 * bloque entre dos vecinos que tienen lugar libre entre medio, solo se
 * escribe el bloque. Sin hueco habría que recorrer y reescribir todo lo que
 * viene después, que son miles de filas, y cada una le sube el `rev` y le
 * manda un delta a las otras dos PCs.
 */

/** El paso con el que se reparte el orden. */
export const PASO = 1000

/** Lo mínimo que hace falta de un artículo para ordenarlo. */
export interface Ordenable {
  id: string
  orden: number
}

/** Un artículo al que hay que cambiarle el orden. */
export interface NuevoOrden {
  id: string
  orden: number
}

/**
 * Dónde queda cada cosa después de mover un bloque.
 *
 * `lista` es el catálogo entero tal como se ve, ya ordenado. `bloque` son los
 * ids a mover, en el orden en que tienen que quedar. `antesDe` es el id del
 * artículo delante del cual se los pone; `null` los manda al final.
 *
 * Devuelve **solo los que cambian**. Lo que ya está en su lugar no se
 * escribe: escribirlo igual le subiría el `rev` y las otras dos PCs se
 * bajarían un delta que no cambia nada.
 */
export function moverBloque(
  lista: readonly Ordenable[],
  bloque: readonly string[],
  antesDe: string | null,
): NuevoOrden[] {
  if (bloque.length === 0) return []

  const delBloque = new Set(bloque)
  const resto = lista.filter((a) => !delBloque.has(a.id))

  // Mover algo delante de sí mismo no es mover nada.
  if (antesDe !== null && delBloque.has(antesDe)) return []

  const donde = antesDe === null ? resto.length : resto.findIndex((a) => a.id === antesDe)
  if (donde === -1) return []

  const antes = donde === 0 ? 0 : resto[donde - 1]!.orden
  const despues = donde === resto.length ? antes + PASO * (bloque.length + 1) : resto[donde]!.orden

  const hueco = despues - antes
  const cuantos = bloque.length

  // Hace falta un valor entero distinto para cada uno, estrictamente entre
  // los dos vecinos. Con hueco justo, los redondeos los pisarían entre sí.
  if (hueco >= cuantos + 1) {
    const paso = hueco / (cuantos + 1)
    const movidos = bloque.map((id, i) => ({ id, orden: antes + Math.round(paso * (i + 1)) }))
    return soloLosQueCambian(lista, movidos)
  }

  // No entró: se reparte todo de nuevo. Pasa poco —hay mil de lugar entre
  // vecino y vecino— y es la salida honesta, mejor que apretar los valores
  // hasta que dos queden iguales y la lista se baraje sola.
  return soloLosQueCambian(lista, repartirDeNuevo(resto, bloque, donde, lista))
}

/** El orden que tendría cada uno si se repartiera la lista entera de cero. */
function repartirDeNuevo(
  resto: readonly Ordenable[],
  bloque: readonly string[],
  donde: number,
  lista: readonly Ordenable[],
): NuevoOrden[] {
  const porId = new Map(lista.map((a) => [a.id, a]))
  const final: string[] = [
    ...resto.slice(0, donde).map((a) => a.id),
    ...bloque.filter((id) => porId.has(id)),
    ...resto.slice(donde).map((a) => a.id),
  ]
  return final.map((id, i) => ({ id, orden: (i + 1) * PASO }))
}

function soloLosQueCambian(
  lista: readonly Ordenable[],
  propuestos: readonly NuevoOrden[],
): NuevoOrden[] {
  const actual = new Map(lista.map((a) => [a.id, a.orden]))
  return propuestos.filter((p) => actual.get(p.id) !== p.orden)
}

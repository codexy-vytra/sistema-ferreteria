import { normalizarTexto } from './texto-busqueda'

/**
 * Orden de los artículos de la lista.
 *
 * **El orden de la planilla manda.** La lista de papel está organizada por
 * rubro y por familia, con un criterio que se fue armando durante años, y
 * reordenarla alfabéticamente la rompe: junta artículos de nichos distintos
 * que casualmente empiezan igual y separa los que van juntos.
 *
 * Lo único que se corrige es lo que de verdad estaba desordenado: dentro de un
 * tramo seguido del MISMO artículo, las medidas van de la más chica a la más
 * grande. Los tornillos de 5/32 aparecían entre los de 3/8 y los de 1/4, y eso
 * obliga a recorrer el tramo entero para encontrar uno.
 *
 * La diferencia es que el reordenamiento es **local**: ningún artículo se
 * mueve fuera de su vecindario. Un tramo de tornillos de bastidor se ordena
 * entre sí y se queda exactamente donde estaba en la lista.
 */

/**
 * Las partes numéricas de una medida, en el orden en que aparecen.
 *
 * Se devuelve una lista y no un número porque las medidas compuestas son la
 * regla en ferretería: "45 x 0,65" es un chapa de 45 por 0,65, y "20-25 MM" es
 * un rango. Comparando lista contra lista, el 45 manda sobre el 0,65 y el
 * orden sale como lo espera cualquiera.
 *
 * Entiende las tres formas en que la lista escribe un número:
 *
 *  - fracciones, que son la mitad de la ferretería: `1/2` -> 0,5
 *  - números mixtos: `1 1/4` -> 1,25
 *  - decimales con coma, que es como se escriben acá: `0,65` -> 0,65
 */
export function valoresDeMedida(medida: string | null): number[] {
  if (!medida) return []

  const valores: number[] = []
  // Un número mixto ("1 1/4"), una fracción ("1/2") o un decimal ("0,65").
  const NUMERO = /(\d+)\s+(\d+)\s*\/\s*(\d+)|(\d+)\s*\/\s*(\d+)|(\d+(?:[.,]\d+)?)/g

  for (const m of medida.matchAll(NUMERO)) {
    const [, entero, numMixto, denMixto, num, den, suelto] = m
    if (entero !== undefined) {
      valores.push(Number(entero) + Number(numMixto) / Number(denMixto))
    } else if (num !== undefined) {
      valores.push(Number(num) / Number(den))
    } else if (suelto !== undefined) {
      valores.push(Number(suelto.replace(',', '.')))
    }
  }

  return valores.filter(Number.isFinite)
}

/**
 * La "familia" de un artículo: su nombre sin los números.
 *
 * "TORNILLO BASTIDOR 5/32 X 2" y "TORNILLO BASTIDOR 1/4 X 3" son el mismo
 * artículo en dos medidas, y esta función les da la misma clave. Es lo que
 * permite juntarlos antes de ordenarlos por tamaño.
 *
 * Se sacan los números y no solo la medida porque el nombre trae medidas que
 * nadie extrajo: la que está en la columna `medida` es una, pero en el nombre
 * puede haber tres.
 */
export function claveDeFamilia(nombre: string): string {
  return normalizarTexto(nombre)
    .replace(/\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function compararValores(a: number[], b: number[]): number {
  // Lo que no tiene medida va al final: son los artículos sueltos de la
  // sección y no aportan nada al recorrer tamaños.
  if (a.length === 0 && b.length > 0) return 1
  if (b.length === 0 && a.length > 0) return -1

  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!
  }
  return a.length - b.length
}

/** Lo mínimo que hace falta de un artículo para ordenarlo. */
export interface ArticuloOrdenable {
  codigoInterno: string
  nombre: string
  medida: string | null
  subcategoria: string | null
  /** El segundo nivel de la lista: el calibre, el tipo. Puede no haber. */
  subdivision: string | null
}

/**
 * Compara dos artículos **del mismo tramo**: mismo artículo, misma sección.
 *
 * No mira el nombre, porque dentro de un tramo el nombre es el mismo salvo
 * por la medida. Mirarlo sería comparar "1/2" contra "1 1/2" como texto, que
 * es justo el orden que se está tratando de arreglar.
 *
 * El código queda como último desempate, y no es un detalle: sin él, dos
 * artículos iguales en nombre y medida podrían salir en distinto orden en cada
 * carga, y la lista del mostrador bailaría sola entre una PC y otra.
 */
export function compararParaLista(a: ArticuloOrdenable, b: ArticuloOrdenable): number {
  const porMedida = compararValores(
    valoresDeMedida(a.medida ?? a.nombre),
    valoresDeMedida(b.medida ?? b.nombre),
  )
  if (porMedida !== 0) return porMedida

  return a.codigoInterno.localeCompare(b.codigoInterno, 'es', { numeric: true })
}

/** Dos artículos son del mismo tramo si son el mismo artículo en la misma sección. */
function mismoTramo(a: ArticuloOrdenable, b: ArticuloOrdenable): boolean {
  return (
    a.subcategoria === b.subcategoria &&
    a.subdivision === b.subdivision &&
    claveDeFamilia(a.nombre) === claveDeFamilia(b.nombre)
  )
}

/**
 * Ordena el catálogo para mostrarlo, respetando el orden de la planilla.
 *
 * El recorrido es el de la lista —por código, que es el orden en que se fue
 * cargando— y lo único que se reacomoda son las medidas **dentro de un tramo
 * seguido del mismo artículo**.
 *
 * Que el reordenamiento sea local y no por sección es la diferencia entre
 * arreglar algo y romper otra cosa. Ordenando la sección entera por nombre,
 * artículos de nichos distintos que empiezan parecido terminan mezclados y
 * los que van juntos quedan separados. Ordenando de a tramos, ningún artículo
 * se mueve fuera de su vecindario: un tramo de tornillos de bastidor se
 * ordena entre sí y se queda exactamente donde estaba.
 */
export function ordenarParaLista<T extends ArticuloOrdenable>(articulos: readonly T[]): T[] {
  const porCodigo = [...articulos].sort((a, b) =>
    a.codigoInterno.localeCompare(b.codigoInterno, 'es', { numeric: true }),
  )

  const salida: T[] = []
  for (let inicio = 0; inicio < porCodigo.length; ) {
    let fin = inicio + 1
    while (fin < porCodigo.length && mismoTramo(porCodigo[fin]!, porCodigo[inicio]!)) fin++

    salida.push(...porCodigo.slice(inicio, fin).sort(compararParaLista))
    inicio = fin
  }
  return salida
}

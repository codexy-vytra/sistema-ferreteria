/**
 * Empareja dos listas que son la misma salvo altas y bajas, en orden.
 *
 * Lo usan los comandos que traen datos de la planilla a la base: el catálogo
 * está cargado desde esa misma planilla y conserva su orden, pero los
 * nombres ya no coinciden --se limpiaron, se les sacó la medida a una
 * columna propia, se desabreviaron-- así que no sirven de llave. Lo que sí
 * se mantiene es la secuencia, y sobre eso se puede hacer un `diff`.
 */

/**
 * Es el algoritmo de `diff` por anclas, el mismo que usa git: se buscan los
 * nombres que aparecen UNA sola vez de cada lado, que por eso no se pueden
 * confundir con ningún otro, y se usan de clavo. Entre dos clavos, lo que
 * queda es un tramo corto; si de los dos lados tiene la misma cantidad, se
 * emparejan en orden uno a uno, y si no, se vuelve a buscar clavos adentro.
 *
 * Hace falta porque el desfasaje entre la planilla y la base NO ES PAREJO:
 * se arrastra a lo largo de la lista a medida que aparecen filas que la base
 * no tiene y productos que la planilla no trae. Emparejar con un corrimiento
 * fijo funciona al principio y después empieza a poner cada cosa un par de
 * renglones más abajo de donde va, que es como los huecos terminaron
 * partiendo los discos diamantados por el medio.
 */
export function emparejarEnOrden(
  izquierda: readonly string[],
  derecha: readonly string[],
): Map<number, number> {
  const pares = new Map<number, number>()

  const tramo = (i0: number, i1: number, d0: number, d1: number, vueltas: number): void => {
    const largoI = i1 - i0
    const largoD = d1 - d0
    if (largoI <= 0 || largoD <= 0) return

    // Las puntas que ya coinciden salen del problema: achican el tramo y no
    // hace falta ningún ancla para resolverlas.
    let a = i0
    let b = d0
    while (a < i1 && b < d1 && izquierda[a] === derecha[b]) {
      pares.set(a, b)
      a++
      b++
    }
    let z = i1
    let y = d1
    while (z > a && y > b && izquierda[z - 1] === derecha[y - 1]) {
      pares.set(z - 1, y - 1)
      z--
      y--
    }
    if (a >= z || b >= y) return

    // Mismo largo y sin más vueltas: se emparejan en orden. El nombre cambió
    // pero la posición no, que es de lo que se trata.
    if (vueltas === 0) {
      if (z - a === y - b) for (let k = 0; k < z - a; k++) pares.set(a + k, b + k)
      return
    }

    const anclas = clavosDe(izquierda, a, z, derecha, b, y)
    if (anclas.length === 0) {
      if (z - a === y - b) for (let k = 0; k < z - a; k++) pares.set(a + k, b + k)
      return
    }

    let ultimoI = a
    let ultimoD = b
    for (const [i, d] of anclas) {
      tramo(ultimoI, i, ultimoD, d, vueltas - 1)
      pares.set(i, d)
      ultimoI = i + 1
      ultimoD = d + 1
    }
    tramo(ultimoI, z, ultimoD, y, vueltas - 1)
  }

  tramo(0, izquierda.length, 0, derecha.length, VUELTAS_DE_ANCLAS)
  return pares
}

/** Cuántas veces se vuelve a buscar anclas adentro de un tramo sin resolver. */
const VUELTAS_DE_ANCLAS = 12

/**
 * Los nombres que aparecen una sola vez de cada lado, en orden creciente.
 *
 * Un nombre repetido no sirve de clavo: no se sabe cuál de las dos veces es.
 * Y de los que quedan se toma la subsecuencia creciente más larga, porque
 * dos listas en el mismo orden no pueden tener clavos cruzados: si los hay,
 * alguno está mal y conviene dejarlo afuera antes que torcer el tramo.
 */
function clavosDe(
  izquierda: readonly string[],
  i0: number,
  i1: number,
  derecha: readonly string[],
  d0: number,
  d1: number,
): [number, number][] {
  const unaVezEnDerecha = new Map<string, number>()
  const repetidoDerecha = new Set<string>()
  for (let d = d0; d < d1; d++) {
    const k = derecha[d]!
    if (unaVezEnDerecha.has(k)) repetidoDerecha.add(k)
    else unaVezEnDerecha.set(k, d)
  }

  const vistos = new Set<string>()
  const repetidoIzquierda = new Set<string>()
  for (let i = i0; i < i1; i++) {
    const k = izquierda[i]!
    if (vistos.has(k)) repetidoIzquierda.add(k)
    vistos.add(k)
  }

  const candidatos: [number, number][] = []
  for (let i = i0; i < i1; i++) {
    const k = izquierda[i]!
    if (k === '' || repetidoIzquierda.has(k) || repetidoDerecha.has(k)) continue
    const d = unaVezEnDerecha.get(k)
    if (d !== undefined) candidatos.push([i, d])
  }

  return crecientesMasLargos(candidatos)
}

/** La subsecuencia más larga de pares cuyo segundo índice también crece. */
function crecientesMasLargos(pares: readonly [number, number][]): [number, number][] {
  if (pares.length === 0) return []

  // Paciencia: `colas[l]` es el menor final posible de una subsecuencia de
  // largo l + 1, y `dedo` recuerda de quién viene cada uno para rearmarla.
  const colas: number[] = []
  const dedo = new Array<number>(pares.length).fill(-1)

  for (let n = 0; n < pares.length; n++) {
    const valor = pares[n]![1]
    let bajo = 0
    let alto = colas.length
    while (bajo < alto) {
      const medio = (bajo + alto) >> 1
      if (pares[colas[medio]!]![1] < valor) bajo = medio + 1
      else alto = medio
    }
    dedo[n] = bajo > 0 ? colas[bajo - 1]! : -1
    colas[bajo] = n
  }

  const salida: [number, number][] = []
  let n = colas[colas.length - 1] ?? -1
  while (n >= 0) {
    salida.push(pares[n]!)
    n = dedo[n]!
  }
  return salida.reverse()
}

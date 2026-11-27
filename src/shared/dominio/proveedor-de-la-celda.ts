import { distribuidorDe, rubroDelTrozo, trozosDeLaCelda } from './columna-proveedor'
import { extraerMarcas } from './marca'
import { normalizarTexto, sinEspacios } from './texto-busqueda'

/**
 * A cuál de los proveedores de la casa se refiere la columna A de la planilla.
 *
 * La columna mezcla tres cosas --el proveedor, el rubro y a veces la marca--
 * y los proveedores ya están definidos en la plataforma: son una lista
 * cerrada. Esta función **no inventa proveedores**. Solo reconoce, dentro de
 * la celda, a alguno de los que ya existen. Lo que no reconoce lo devuelve
 * tal cual, para que lo decida una persona.
 *
 * El orden de búsqueda importa, y por eso esto no es `leerColumnaProveedor`:
 *
 *  1. primero la lista de la casa, entera y con sus alias ("MIG" es LUZMAR);
 *  2. después, palabra por palabra ("RUHLMAN FERRALSUR" se le compra a Ferralsur);
 *  3. después, las marcas que se le compran a otro (Emtop la trae Distriplus);
 *  4. y recién al final, el rubro.
 *
 * Al revés, "BAZAR" y "PAPELERA" caerían como rubros, y para la casa son
 * proveedores. Y "SANITARIOS / cerda" se lee como Cerda, no como
 * "sanitarios": el rubro solo gana cuando la celda no nombra a nadie.
 */

export interface ProveedoresConocidos {
  /** Los que son proveedores sin discusión, por su clave. */
  firmes: ReadonlyMap<string, string>
  /**
   * Los que están cargados pero no se sabe si son un proveedor.
   *
   * "BULONERIA" a secas puede ser cualquiera de las tres bulonerías; si la
   * celda no dice nada más, la respuesta es "no se sabe", no Bulonería.
   */
  dudosos: ReadonlyMap<string, string>
  /** Formas abreviadas o con algo pegado, por su clave: "MIG" -> LUZMAR. */
  alias: ReadonlyMap<string, string>
  /**
   * Los que solos son un proveedor y acompañados son el rubro, por su clave.
   *
   * "BULONERIA" a secas es la de Centro; en "BULONERIA / bulosur" es
   * Bulosur. Gana solo si la celda no nombra a nadie más.
   */
  aSecas?: ReadonlyMap<string, string>
}

export type LecturaDeLaCelda =
  | {
      tipo: 'proveedor'
      /** El principal: el primero de la lista que aparece en la celda. */
      proveedor: string
      /** Todos los de la lista que nombra, en orden. */
      todos: string[]
    }
  | {
      tipo: 'dudoso'
      dudoso: string
      /**
       * Los de la lista que la celda nombra DESPUÉS del dudoso.
       *
       * En "DISTRINOR / FERROBASE" el principal es Distrinor, que es justo lo que
       * está en duda. Ferrobase es una pista para quien conteste, no la
       * respuesta: tomarlo como principal sería saltearse al primero.
       */
      despues: string[]
    }
  | { tipo: 'rubro'; rubro: string }
  | { tipo: 'desconocido'; texto: string }
  | { tipo: 'vacia' }

/** La clave con la que se comparan dos nombres: sin espacios ni acentos. */
export const claveDeProveedor = (nombre: string): string => sinEspacios(normalizarTexto(nombre))

/** Debajo de esto, una palabra suelta no alcanza para reconocer a nadie. */
const LARGO_MINIMO_DE_PALABRA = 3

/**
 * Un pedazo que niega: "LUCAS NO", "MIG NO TIENE".
 *
 * Es la anotación de que a ese proveedor se le preguntó y no lo tiene. Leerla
 * como "se le compra a Lucas" es exactamente lo contrario de lo que dice.
 */
const NIEGA = /(^|\s)no(\s|$)/i

export function leerProveedorDeLaCelda(
  celda: string,
  conocidos: ProveedoresConocidos,
): LecturaDeLaCelda {
  const firmes: string[] = []
  let dudoso: string | null = null
  let siVaSolo: string | null = null
  let rubro: string | null = null
  let desconocido: string | null = null
  /** Qué se reconoció primero: decide quién es el principal. */
  let primero: 'firme' | 'dudoso' | null = null

  const firme = (k: string): string | null =>
    conocidos.firmes.get(k) ?? conocidos.alias.get(k) ?? null
  const anotarFirme = (nombre: string) => {
    primero ??= 'firme'
    if (!firmes.includes(nombre)) firmes.push(nombre)
  }
  /**
   * Un dudoso que además es un rubro --"BULONERIA"-- no cuenta como el
   * primero nombrado: en "BULONERIA / bulosur" la bulonería es el estante y
   * Bulosur la casa. Uno que es un nombre --"DISTRINOR", "FER"-- sí cuenta.
   */
  const anotarDudoso = (nombre: string, comoSeEscribio: string) => {
    dudoso ??= nombre
    if (rubroDelTrozo(comoSeEscribio) === null) primero ??= 'dudoso'
  }

  // Los pedazos que niegan se apartan antes de leer nada.
  const afirmados: string[] = []
  for (const pedazo of celda.split('/')) {
    if (NIEGA.test(pedazo)) desconocido ??= pedazo.trim().replace(/\s+/g, ' ').toUpperCase()
    else afirmados.push(pedazo)
  }

  for (const trozo of trozosDeLaCelda(afirmados.join(' / '))) {
    const k = claveDeProveedor(trozo)

    // 1. El pedazo entero.
    const entero = firme(k)
    if (entero !== null) {
      anotarFirme(entero)
      continue
    }
    const solo = conocidos.aSecas?.get(k)
    if (solo !== undefined) {
      siVaSolo ??= solo
      continue
    }
    const dudosoEntero = conocidos.dudosos.get(k)
    if (dudosoEntero !== undefined) {
      // "PILAS MELE" está en duda entero: no se lo parte para encontrarle
      // adentro un "PILAS" que sí es firme, porque justamente eso es lo que
      // no se sabe.
      anotarDudoso(dudosoEntero, trozo)
      continue
    }

    // 2. Palabra por palabra: "RIO 6001", "LIMPIEZA VIEJO", "RUHLMAN FERRALSUR".
    let encontroAlguno = false
    for (const palabra of trozo.split(/\s+/)) {
      const kp = claveDeProveedor(palabra)
      if (kp.length < LARGO_MINIMO_DE_PALABRA) continue
      const porPalabra = firme(kp)
      if (porPalabra !== null) {
        anotarFirme(porPalabra)
        encontroAlguno = true
        continue
      }
      const soloPorPalabra = conocidos.aSecas?.get(kp)
      if (soloPorPalabra !== undefined) {
        siVaSolo ??= soloPorPalabra
        encontroAlguno = true
        continue
      }
      const dudosoPorPalabra = conocidos.dudosos.get(kp)
      if (dudosoPorPalabra !== undefined) {
        anotarDudoso(dudosoPorPalabra, palabra)
        encontroAlguno = true
      }
    }
    if (encontroAlguno) continue

    // 3. Una marca que se le compra a otro: a Emtop la trae Distriplus.
    const porMarca = extraerMarcas(trozo)
      .map((m) => distribuidorDe(m))
      .find((d): d is string => d !== null && firme(claveDeProveedor(d)) !== null)
    if (porMarca !== undefined) {
      anotarFirme(firme(claveDeProveedor(porMarca))!)
      continue
    }

    // 4. El rubro, o lo que no se reconoce.
    const comoRubro = rubroDelTrozo(trozo)
    if (comoRubro !== null) rubro ??= comoRubro
    else desconocido ??= trozo
  }

  if (primero === 'dudoso' && dudoso !== null) return { tipo: 'dudoso', dudoso, despues: firmes }
  if (firmes.length > 0) return { tipo: 'proveedor', proveedor: firmes[0]!, todos: firmes }
  if (siVaSolo !== null && dudoso === null) {
    return { tipo: 'proveedor', proveedor: siVaSolo, todos: [siVaSolo] }
  }
  if (dudoso !== null) return { tipo: 'dudoso', dudoso, despues: [] }
  if (rubro !== null) return { tipo: 'rubro', rubro }
  if (desconocido !== null) return { tipo: 'desconocido', texto: desconocido }
  return { tipo: 'vacia' }
}

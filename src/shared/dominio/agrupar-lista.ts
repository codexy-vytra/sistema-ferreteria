import { normalizarTexto, sinEspacios } from './texto-busqueda'

/**
 * Arma los renglones de la lista: secciones, subsecciones y artículos.
 *
 * La planilla marca las secciones, pero no siempre. Hay secciones como
 * "DRAGO GUSTAVO" con 123 artículos adentro y ni un encabezado en el medio:
 * las lijas al agua, las telas de esmeril y los discos de lija van uno atrás
 * del otro sin nada que los separe, y recorrer eso es ir leyendo nombre por
 * nombre.
 *
 * Donde la planilla no pone título igual separa: deja un renglón en blanco.
 * Entre los discos Patrol amarillos y los azules hay una fila vacía y nada
 * más. Ese hueco es el que se dibuja, y se dibuja vacío.
 *
 * Deducirle un nombre a esos tramos se probó y salió mal. Los títulos salían
 * del nombre del primer artículo del tramo: acertaban a veces, y el resto
 * del tiempo anunciaban una categoría que no existe, como pasó con los
 * discos diamantados. Un espacio dice lo mismo —acá empieza otra cosa— y
 * nunca dice algo falso.
 *
 * Cuando la sección ya nombra la mercadería, la subsección dice solo lo que
 * la distingue: abajo de "CINTAS DE PAPEL", los tramos se llaman "BLANCAS" y
 * "AZULES" y no "CINTA PAPEL BLANCA". Repetir el nombre de la sección en
 * cada subsección es ruido.
 *
 * El criterio es UNO SOLO y vale igual para las que marcó la planilla y para
 * las que se deducen: **una subsección se abre si agrupa tres o más
 * artículos**. Con uno o dos no se abre nada y quedan sueltos adentro de la
 * sección. El flapper con vaso es uno solo, la lámpara con fotocélula son dos
 * —la fría y la cálida—: ponerles encabezado propio es escribir el nombre del
 * artículo arriba del artículo. En cambio los tornillos 3/16 son diez medidas
 * y ahí el encabezado es justamente lo que deja recorrerlos.
 */

/** Lo mínimo que hace falta de un artículo para agruparlo. */
export interface ArticuloAgrupable {
  codigoInterno: string
  nombre: string
  subcategoria: string | null
  /** La subdivisión que marcó la planilla, cuando le puso título. */
  subdivision: string | null
  /** Arriba de este artículo la planilla deja un renglón en blanco. */
  abreGrupo: boolean
  /** La medida, de donde sale el calibre que separa un tramo del siguiente. */
  medida: string | null
}

export type RenglonDeLista<T> =
  /**
   * El hueco entre dos grupos que la planilla separa sin ponerles título.
   *
   * No lleva nombre ni línea: es aire. Lo único que necesita es el tono de
   * su sección, para que el hueco no corte la banda de color.
   */
  | { tipo: 'separador'; clave: string; subcategoria: string | null }
  | {
      tipo: 'seccion'
      clave: string
      nombre: string
      cantidad: number
      subcategoria: string | null
    }
  | {
      tipo: 'subseccion'
      clave: string
      nombre: string
      /** La sección a la que pertenece: de ahí sale su tono. */
      subcategoria: string | null
      /** El valor guardado, que es lo que renombra el lápiz. */
      subdivision: string
      /**
       * Cuántos artículos agrupa en toda la sección, que es el alcance que
       * tendría renombrarla. No es el largo del tramo: la planilla parte la
       * misma subdivisión en varias tandas.
       */
      cantidad: number
    }
  | { tipo: 'articulo'; clave: string; articulo: T; indice: number }

/**
 * Unidades que delatan que la medida es un peso, un volumen o un largo.
 *
 * Donde aparece una de estas, el número no es un calibre: "1/8 KG" es un
 * octavo de kilo y "3 x 1,50 mts" es una lona.
 */
const UNIDAD_DE_MEDIDA = /\b(kgs?|grs?|g|kilos?|lts?|l|cc|ml|mts?|m|cm|mm|un|unid)\b/i

/**
 * El calibre de una medida, o `null` si esa medida no tiene calibre.
 *
 * En la bulonería la medida es "calibre por largo" --"4 x 1/2", "2,5 x 16"--
 * y el primero es el que manda: los tornillos del 4 son una cosa y los del
 * 6 son otra, aunque los dos vengan en todos los largos.
 *
 * Fuera de la bulonería no hay calibre ninguno, y leerlo igual parte la
 * lista donde no corresponde. Las colas vinílicas vienen en 1/8 KG, 200 GR,
 * 1/4 KG y 1/2 KG: tomando el primer número salen los calibres 1, 200, 1 y
 * 1, y la cola queda cortada en tres pedazos en medio de su propio grupo.
 *
 * Por eso se piden las dos cosas que tiene una medida de bulonería y no
 * tiene un peso: la forma "algo POR algo", y ninguna unidad escrita.
 */
function calibreDe(medida: string | null): string | null {
  if (medida === null) return null
  if (UNIDAD_DE_MEDIDA.test(medida)) return null

  const partes = medida.split(/\s*[x×]\s*/i)
  if (partes.length < 2) return null

  // El término entero, no su primer dígito: en "1/8 x 3/8" el calibre es un
  // octavo, y quedarse con el 1 lo mezclaría con el 1/4 y con el 1/2.
  const primera = (partes[0] ?? '').trim()
  return /^\d+(?:[.,]\d+)?(?:\/\d+)?$/.test(primera) ? primera.replace('.', ',') : null
}

/**
 * Dónde cambia el calibre, para separar un tramo del siguiente.
 *
 * La planilla separa con un renglón en blanco los tramos que ella misma
 * quiso separar, pero en las secciones largas de bulonería no siempre lo
 * hizo: los Parker del 4 y los del 6 venían de corrido, cincuenta renglones
 * sin un respiro, y no hay forma de ver dónde termina uno.
 *
 * **La regla se mide, no se configura.** Solo se corta cuando los tramos de
 * un mismo calibre son TRAMOS: si de un lado o del otro hay al menos dos
 * artículos seguidos con el mismo, el calibre está agrupando algo y el
 * corte ayuda. Donde cada artículo tiene su medida --las herramientas, los
 * accesorios-- ningún tramo llega a dos y no se corta nada, que es lo que
 * evita llenar la lista de huecos.
 */
function cortesPorCalibre<T extends ArticuloAgrupable>(
  articulos: readonly T[],
): ReadonlySet<number> {
  const cortes = new Set<number>()

  /** Cuántos artículos tenía el tramo anterior, para decidir si vale cortar. */
  let largoAnterior = 0
  let inicio = 0
  while (inicio < articulos.length) {
    // El tramo: los que siguen con el mismo calibre, en la misma sección.
    const calibre = calibreDe(articulos[inicio]!.medida)
    let largo = 1
    while (inicio + largo < articulos.length) {
      const b = articulos[inicio + largo]!
      if (b.subcategoria !== articulos[inicio]!.subcategoria) break
      if (calibreDe(b.medida) !== calibre) break
      largo++
    }

    const anterior = articulos[inicio - 1]
    const mismaSeccion =
      anterior !== undefined && anterior.subcategoria === articulos[inicio]!.subcategoria
    if (
      calibre !== null &&
      mismaSeccion &&
      (largo >= TRAMO_QUE_AGRUPA || largoAnterior >= TRAMO_QUE_AGRUPA)
    ) {
      cortes.add(inicio)
    }

    largoAnterior = largo
    inicio += largo
  }

  return cortes
}

/** Desde cuántos artículos seguidos un calibre está agrupando algo. */
const TRAMO_QUE_AGRUPA = 2

/**
 * Cuántos artículos seguidos hacen falta para abrir una subsección.
 *
 * Con menos, el encabezado ocupa casi tanto como lo que agrupa y la lista se
 * llena de títulos de dos renglones, que es peor que no tener ninguno.
 */
const MINIMO_PARA_SUBSECCION = 3

/**
 * Un nombre de subseccion de una sola letra no dice nada... salvo que sea un
 * numero.
 *
 * En la bulonería el calibre ES el nombre del grupo: los Parker van en 4, 6,
 * 7, 8 y los Mitofix en 2,5, 3, 3,5, 4. Son la numeración americana, no
 * milímetros, y el numero solo es exactamente como figura en la lista de
 * papel. Pedirle dos caracteres dejaba sin titulo justo a la mitad de los
 * grupos --el "3" no, el "3,5" si-- y la lista quedaba partida sin que se
 * entendiera por que.
 */
function valeComoNombre(nombre: string): boolean {
  return nombre.length >= 2 || /^\d$/.test(nombre)
}

/** Palabras que no distinguen nada y no valen como nombre de subsección. */
const VACIAS = new Set(['DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'P', 'PARA', 'CON', 'SIN', 'Y', 'A'])

/**
 * Lo que queda de una medida cuando se le sacan los números.
 *
 * "SOPLETE TECHISTA 1/2 O 3/8 X 2200" sin números es "SOPLETE TECHISTA O X":
 * la "o" y la "x" eran el "ó" de las dos medidas y el "por". Sueltas no
 * dicen nada y ensucian el encabezado.
 */
const SOBRAS_DE_MEDIDA = new Set([
  'X',
  'O',
  'Y',
  'A',
  'DE',
  '-',
  '/',
  '+',
  '.',
  ',',
  // Las unidades quedan igual de huérfanas: "CINTA BIFAZ X 1,4 MTS" sin los
  // números es "CINTA BIFAZ X MTS", y lo que nombra al artículo es "CINTA
  // BIFAZ".
  'MT',
  'MTS',
  'M',
  'CM',
  'MM',
  'KG',
  'GR',
  'GRS',
  'LT',
  'LTS',
  'ML',
  'CC',
  'W',
  'KW',
  'V',
  'HP',
  'UN',
  'PULG',
  'KIT',
  'CJA',
])

/** Saca del final las palabras que quedaron huérfanas al sacar los números. */
function limpiarSobras(palabras: readonly string[]): string {
  const quedan = [...palabras]
  while (quedan.length > 0 && SOBRAS_DE_MEDIDA.has(quedan[quedan.length - 1]!.toUpperCase())) {
    quedan.pop()
  }
  return quedan
    .join(' ')
    .replace(/[\s.,;:/-]+$/, '')
    .trim()
}

/**
 * Separa las palabras que la planilla pegó con un punto.
 *
 * "LAMP.GOTA" son dos palabras, y sin separarlas la segunda no se compara
 * contra nada: la subsección queda "LAMP.GOTA" abajo de "LAMPARAS LED" en vez
 * de "GOTA". Solo se parte el punto que está entre dos letras, así "1.5" y
 * "4 1/2" siguen enteros.
 */
function separarPegadasPorPunto(texto: string): string {
  return texto.replace(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])\.(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, '$1 ')
}

/**
 * Le saca al nombre de la familia lo que la sección ya dice.
 *
 * La comparación es por prefijo y no por igualdad para que "CINTA" se tape
 * con "CINTAS": la planilla escribe la sección en plural y el artículo en
 * singular todo el tiempo.
 *
 * Devuelve `null` cuando no queda NADA que distinga, que no es lo mismo que
 * quedar vacío: abajo de "DESTORNILLADORES BREMEN", una subsección que se
 * llama "DESTORNILLADOR" no separa nada de nada. Cada quien decide qué hacer
 * con eso: la planilla no abre la subsección, y las deducidas prefieren
 * repetir el nombre entero antes que quedarse sin encabezado.
 */
function loQueDistingue(familiaCruda: string, seccion: string | null): string | null {
  const familia = separarPegadasPorPunto(familiaCruda)
  if (!seccion) return familia

  const deLaSeccion = normalizarTexto(seccion)
    .split(' ')
    .map((p) => p.replace(/["'.]/g, ''))
    .filter(Boolean)
  const tapada = (palabra: string) => {
    // Sin sacarle el punto, "LAMP." no se reconoce dentro de "LAMPARAS" y la
    // subsección termina llamándose "LAMP. BULBO" abajo de "LAMPARAS LED".
    const p = normalizarTexto(palabra).replace(/["'.]/g, '')
    if (p.length < 3) return false
    return deLaSeccion.some((s) => s.startsWith(p) || p.startsWith(s))
  }

  const quedan = familia.split(' ').filter((p) => p && !tapada(p))
  const utiles = quedan.filter((p) => !VACIAS.has(p.toUpperCase()))

  if (utiles.length === 0) return null
  return quedan
    .join(' ')
    .replace(/^[\s.,;:/-]+/, '')
    .trim()
}

/**
 * Agrupa la lista ya ordenada.
 *
 * Recibe los artículos en el orden en que se muestran y devuelve los
 * renglones a dibujar. Es una función pura: la pantalla solo los pinta.
 */
export function agruparParaLista<T extends ArticuloAgrupable>(
  articulos: readonly T[],
): RenglonDeLista<T>[] {
  // Se cuenta cada sección UNA vez, antes de recorrer. Contarla adentro del
  // bucle sería recorrer el catálogo por cada sección: con 7.500 artículos y
  // 300 secciones, millones de comparaciones.
  const porSeccion = new Map<string, number>()
  for (const a of articulos) {
    const clave = a.subcategoria ?? ''
    porSeccion.set(clave, (porSeccion.get(clave) ?? 0) + 1)
  }

  const dePlanilla = subseccionesDePlanilla(articulos)
  const porCalibre = cortesPorCalibre(articulos)

  // Qué artículos cubre cada tramo que SÍ abre. Lo que queda afuera son los
  // sueltos, y son los que cierran el encabezado que venía abierto.
  const cubierto = new Array<boolean>(articulos.length).fill(false)
  for (const [inicio, s] of dePlanilla) {
    for (let j = inicio; j < inicio + s.largo && j < articulos.length; j++) cubierto[j] = true
  }

  const salida: RenglonDeLista<T>[] = []
  let seccion: string | null | undefined
  let subseccion: string | null = null

  for (let i = 0; i < articulos.length; i++) {
    const a = articulos[i]!

    const abre = dePlanilla.get(i)
    // Se compara el nombre y no el origen: cuando la planilla marca "LAMP.
    // BULBO LED" y justo abajo siguen los bulbos sin marcar, los dos tramos
    // se llaman "BULBO" y un segundo encabezado igual al de arriba sobra.
    const abreSubseccion = abre !== undefined && abre.nombre !== subseccion
    const nuevaSeccion = a.subcategoria !== seccion

    if (nuevaSeccion) {
      seccion = a.subcategoria
      // Sección nueva: la subsección anterior ya no vale.
      subseccion = null
      // Sin categoría no se dibuja encabezado. Un "Sin sección" arriba de
      // los artículos es un título que no dice nada y ocupa el lugar de
      // uno que sí: donde la lista no agrupa, los artículos van de
      // corrido. Es lo que pasa con los anafes y los faroles del principio,
      // que venían bajo el nombre del proveedor.
      if (seccion !== null) {
        salida.push({
          tipo: 'seccion',
          clave: `s:${seccion}:${i}`,
          nombre: seccion,
          cantidad: porSeccion.get(seccion) ?? 0,
          subcategoria: seccion,
        })
      }
    }

    // Un artículo suelto cierra la subsección que venía abierta. Sin esto,
    // las dos velitas que no llegaron al mínimo quedaban abajo del encabezado
    // "GOTA", y el encabezado pasaba a decir algo falso.
    if (!cubierto[i]) subseccion = null

    // El hueco se dibuja solo donde no hay un encabezado.
    //
    // El título ya separa, y mucho más fuerte que un espacio: los dos juntos
    // lo dejan flotando en el aire. El aire es para los grupos que la lista
    // separa SIN ponerles nombre, que son la mayoría.
    if ((a.abreGrupo || porCalibre.has(i)) && !nuevaSeccion && !abreSubseccion) {
      salida.push({
        tipo: 'separador',
        clave: `sep:${a.codigoInterno}`,
        subcategoria: seccion ?? null,
      })
    }

    if (abreSubseccion) {
      subseccion = abre.nombre
      salida.push({
        tipo: 'subseccion',
        clave: `ss:${seccion ?? ''}:${abre.nombre}:${i}`,
        nombre: abre.nombre,
        subcategoria: seccion ?? null,
        subdivision: abre.subdivision,
        cantidad: abre.cantidad,
      })
    }

    salida.push({ tipo: 'articulo', clave: a.codigoInterno, articulo: a, indice: i })
  }

  return salida
}

/**
 * La clave de una subdivisión dentro de su sección.
 *
 * Se arma con JSON y no pegando los dos textos con un separador porque no hay
 * separador seguro: con una barra, la subdivisión "1/8" de la sección
 * "TORNILLOS" y la "8" de la sección "TORNILLOS 1" caerían en la misma clave.
 */
function claveDeSubdivision(subcategoria: string | null, subdivision: string): string {
  return JSON.stringify([subcategoria, mismaCosa(subdivision)])
}

/**
 * La forma en que dos nombres son el mismo nombre.
 *
 * La planilla escribe el mismo grupo de varias maneras en la misma sección:
 * "LAMP. GOTA" en una tanda y "LAMP.GOTA" en la otra, "FL APER" con el
 * espacio metido adentro de la palabra, el plural donde al de al lado le tocó
 * el singular. Contándolas por separado ninguna llega al mínimo y la sección
 * se queda sin ningún encabezado, que es justo lo contrario de lo que hace
 * falta.
 */
function mismaCosa(texto: string): string {
  return sinEspacios(normalizarTexto(texto)).replace(/["'.]/g, '').replace(/s$/, '')
}

/** Una subsección que sí se dibuja, con todo lo que el renglón necesita. */
interface Subseccion {
  nombre: string
  /**
   * Cuántos artículos agrupa en toda la sección, que es el alcance que
   * tendría renombrarla. No es el largo del tramo: la planilla parte el mismo
   * grupo en varias tandas.
   */
  cantidad: number
  /** Cuántos artículos cubre ESTE tramo, que es lo que se ve seguido. */
  largo: number
  /** El valor guardado, que es lo que renombra el lápiz. */
  subdivision: string
}

/**
 * Dónde abre cada subsección que marcó la planilla.
 *
 * No todas abren. Tres cosas la dejan afuera, y las tres son el mismo
 * criterio visto de distintos lados —un encabezado tiene que ahorrar lectura,
 * no agregarla—:
 *
 *  - **Agrupa menos de tres artículos.** El flapper con vaso es uno solo y la
 *    lámpara con fotocélula son dos, la fría y la cálida.
 *  - **El tramo es un solo artículo.** Aunque la subdivisión llegue a tres
 *    repartida por la sección, un título arriba de un renglón es el nombre
 *    del artículo escrito dos veces.
 *  - **No dice más que la sección.** Abajo de "FLAPERS" una subsección
 *    "FL APER" no distingue nada, y abajo de "DESTORNILLADORES BREMEN"
 *    tampoco lo hace una que se llame "DESTORNILLADOR".
 */
function subseccionesDePlanilla<T extends ArticuloAgrupable>(
  articulos: readonly T[],
): Map<number, Subseccion> {
  // Lo que se cuenta es la subdivisión ENTERA dentro de su sección, no el
  // tramo: la planilla parte el mismo grupo en varias tandas y sumarlas es lo
  // que deja ver que "GOTA" son cuatro lámparas y no dos y dos.
  const total = new Map<string, number>()
  for (const a of articulos) {
    if (a.subdivision === null) continue
    const clave = claveDeSubdivision(a.subcategoria, a.subdivision)
    total.set(clave, (total.get(clave) ?? 0) + 1)
  }

  const abre = new Map<number, Subseccion>()

  let i = 0
  while (i < articulos.length) {
    const a = articulos[i]!
    if (a.subdivision === null) {
      i++
      continue
    }

    // El tramo: los que siguen diciendo lo mismo, en la misma sección.
    const clave = claveDeSubdivision(a.subcategoria, a.subdivision)
    let largo = 1
    while (i + largo < articulos.length) {
      const b = articulos[i + largo]!
      if (b.subdivision === null || b.subcategoria !== a.subcategoria) break
      if (claveDeSubdivision(b.subcategoria, b.subdivision) !== clave) break
      largo++
    }

    const cantidad = total.get(clave) ?? 0
    const nombre = loQueDistingue(a.subdivision, a.subcategoria)?.trim() ?? ''

    /**
     * Si el título dice algo que los artículos no dicen por su cuenta.
     *
     * Es lo que decide si un grupo chico merece encabezado. Las dos cintas
     * aisladoras de 3M se llaman "CINTA AISLADORA" a secas, igual que las
     * cuatro económicas de más arriba: sin el título que diga "3M" no hay
     * manera de saber cuál es cuál. En cambio "FOTOCELULA" arriba de dos
     * "LAMPARA CON FOTOCELULA" no agrega nada, y ahí el encabezado es ruido.
     */
    const agregaInformacion = !articulos
      .slice(i, i + largo)
      .every((x) => mismaCosa(x.nombre).includes(mismaCosa(nombre)))

    const vale =
      (cantidad >= MINIMO_PARA_SUBSECCION || agregaInformacion) &&
      largo > 1 &&
      valeComoNombre(nombre) &&
      mismaCosa(nombre) !== mismaCosa(a.subcategoria ?? '')

    if (vale) {
      abre.set(i, {
        nombre: nombre.toUpperCase(),
        cantidad,
        largo,
        subdivision: a.subdivision,
      })
    }
    i += largo
  }

  return abre
}

/** Hasta cuántas palabras puede tener el nombre de un grupo. */
const MAXIMO_DE_PALABRAS = 5

/**
 * El nombre de un grupo de artículos, sacado de lo que tienen en común.
 *
 * Lo usa el importador para ponerle nombre a los grupos que la planilla
 * separa con una fila en blanco: ahí el grupo ya está dado y lo único que
 * falta es cómo llamarlo.
 *
 * A diferencia de los grupos que hay que deducir, acá **los números se
 * conservan**: en "BANDAS 75 X 457 GR. 80" lo que distingue al grupo del de
 * al lado es justamente el 457, y sacándolo los tres grupos de bandas se
 * llamarían igual.
 *
 * La comparación ignora el plural, porque la lista mezcla las dos formas en
 * el mismo grupo: "LIJAS AL AGUA" arriba de "LIJA NO PAST BCA". Lo que se
 * muestra es como lo escribió el primero.
 */
export function nombreDeGrupo(nombres: readonly string[]): string | null {
  if (nombres.length === 0) return null

  const sinPlural = (p: string) => normalizarTexto(p).replace(/s$/, '')
  const primeras = nombres[0]!.split(/\s+/).filter(Boolean)
  if (primeras.length === 0) return null

  let comun = primeras.length
  for (const nombre of nombres.slice(1)) {
    const otras = nombre.split(/\s+/).filter(Boolean)
    let n = 0
    while (n < comun && n < otras.length && sinPlural(primeras[n]!) === sinPlural(otras[n]!)) n++
    comun = n
    if (comun === 0) return null
  }

  // Un encabezado de más de cinco palabras no es un encabezado, es el
  // nombre del artículo repetido arriba del artículo.
  const nombre = limpiarSobras(primeras.slice(0, Math.min(comun, MAXIMO_DE_PALABRAS)))
  return valeComoNombre(nombre) ? nombre.toUpperCase() : null
}

/**
 * Une las palabras que la planilla dejó partidas.
 *
 * En la lista original hay cientos de nombres con las palabras cortadas al
 * medio: "TOR NILLO", "AN AFE", "RECA MBIO", "P LAS TICO", "FA ROL". No es un
 * error de tipeo: era un truco para que el buscador de la planilla encontrara
 * los artículos. En un sistema con buscador propio no hacen falta y arruinan
 * tanto la lectura como la búsqueda.
 *
 * La regla, en una frase: **se unen dos palabras solo cuando al menos una de
 * las partes no es una palabra**. "TOR" y "NILLO" no son palabras, "TORNILLO"
 * sí, así que se unen. "GAS" y "NATURAL" son las dos palabras, así que no se
 * tocan por más que exista la posibilidad de pegarlas.
 *
 * Hay un caso que esa regla sola no resuelve: "PIE ZAS", donde las dos partes
 * son palabras de verdad y la unión también. Para esos se exige una prueba
 * extra: que la forma unida ya aparezca escrita junta en la propia lista
 * varias veces. "PIEZAS" aparece 81 veces, así que lo partido es el error.
 * "MEDIA CAÑA" no aparece nunca junto, así que se deja como está.
 *
 * Lo que la regla no alcanza a decidir no se toca: queda listado aparte para
 * que lo mire una persona. Es preferible dejar diez nombres feos que arruinar
 * uno bueno.
 */

/** Cuántas veces tiene que aparecer una forma junta para considerarla válida. */
const MINIMO_PARA_CREERLE = 3

/**
 * Costes de las posibles maneras de cortar una frase. Gana la de menor suma.
 *
 * El que manda es el castigo al fragmento: una parte que no es palabra cuesta
 * mucho más que cualquier unión, así que unir siempre conviene cuando hay un
 * fragmento, y nunca cuando no lo hay.
 */
const COSTE = {
  /** Una palabra de verdad, sola. Es lo normal y no cuesta nada. */
  palabraSola: 0,
  /** Un pedazo suelto que no es palabra. Es lo que se quiere eliminar. */
  fragmentoSuelto: 10,
  /** Unir y que dé una palabra del diccionario. */
  unionDeDiccionario: 1,
  /** Unir y que dé algo que no está en el diccionario pero sí en la lista
   *  (marcas y jerga: EMTOP, KALOP, WIDIA, PPN, SDS). */
  unionDeLaLista: 1.5,
  /**
   * Unir dos palabras de verdad en otra palabra de verdad que la lista ya
   * escribe junta. Es negativo para que gane: es el caso "PIE ZAS".
   */
  unionBienAtestiguada: -0.5,
} as const

/**
 * Símbolos que son texto legítimo aunque no sean palabras.
 *
 * La `X` es el caso que obliga a tener esta lista: aparece 2.700 veces como
 * "3 X 20" y pegada a lo que sigue daría "XMT", que no quiere decir nada.
 */
const SIMBOLOS = new Set(['X'])

/**
 * Las letras que sí son palabras cuando van solas.
 *
 * Importa más de lo que parece: sin esto, "20 A 42 CM" veía la "A" como un
 * pedazo suelto y buscaba a qué pegarla. "CAÑO DE 40 X 1M A WAD" terminaba
 * como "1MA WAD".
 *
 * El resto de las letras sueltas NO entran acá, y es a propósito: "C LA VOS"
 * y "P LAS TICO" solo se arreglan si la letra suelta se considera un pedazo.
 */
const LETRAS_QUE_SON_PALABRA = new Set(['A', 'E', 'O', 'U', 'Y'])

/**
 * Las palabras de dos letras que de verdad aparecen solas en un nombre.
 *
 * El resto de las de dos letras, aunque estén en el diccionario, en esta
 * lista son medio pedazo de palabra: "TE LA ESMERIL" es tela de esmeril,
 * "FA ROLES" son faroles y "GAS BU TANO" es butano. Tratándolas como
 * palabras, ninguna de esas se podía unir, porque la regla pide que al menos
 * una parte NO sea palabra.
 *
 * "TE" y "LA" quedan deliberadamente afuera: en una ferretería la te es una
 * "TEE" con dos íes y el artículo casi no aparece suelto.
 */
const DE_DOS_LETRAS_QUE_SON_PALABRA = new Set([
  'DE', 'EN', 'SE', 'SI', 'NO', 'LO', 'EL', 'AL', 'UN', 'SU', 'MI', 'TU',
  'LE', 'ES', 'NI', 'ME',
])

/** Unidades de medida. Se escriben solas y no se pegan a lo de al lado. */
const UNIDADES = new Set([
  'MT', 'MTS', 'M', 'CM', 'MM', 'KG', 'GR', 'GRS', 'LT', 'LTS', 'ML', 'CC',
  'W', 'KW', 'V', 'HP', 'UN', 'PULG', 'PZA', 'KIT', 'AMP', 'MAH',
])

/** Lo que hace falta saber para decidir: qué es palabra y qué aparece junto. */
export interface Lexico {
  /** ¿Está en el diccionario de español? */
  esDelDiccionario(palabra: string): boolean
  /** Cuántas veces aparece esa forma escrita junta en la lista. */
  vecesEnLaLista(palabra: string): number
}

/** Una pieza de texto: el núcleo de letras, con lo que trae pegado adelante y atrás. */
interface Pieza {
  original: string
  prefijo: string
  nucleo: string
  sufijo: string
}

const SOLO_LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$/

/**
 * Separa una pieza en lo que trae pegado adelante, su última tira de letras y
 * lo que trae pegado atrás.
 *
 * El prefijo es ambicioso a propósito: en "C/COR" el núcleo es "COR" y no "C",
 * porque "C/" es la abreviatura de "con" y la palabra cortada es la de atrás.
 * Sin esto, media lista —que está llena de "P/" y "C/"— quedaba sin tocar.
 */
const CON_NUCLEO =
  /^((?:.*[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ])?)([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)([^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]*)$/
const TIENE_DIGITO = /\d/

/**
 * Normaliza para buscar en el diccionario: mayúsculas y sin tildes.
 *
 * La `ñ` se conserva porque es una letra, no una vocal acentuada: "CAÑO" y
 * "CANO" son dos palabras distintas. Las tildes se sacan porque la lista las
 * escribe como se le ocurre y el diccionario tampoco es consistente: tiene
 * "ESTANDAR" pero no "ESTÁNDAR".
 */
export function normalizarPalabra(palabra: string): string {
  return palabra
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-̂̄-ͯ]/g, '')
    .normalize('NFC')
}

/** ¿Es una palabra de verdad, y no un pedazo suelto? */
function esPalabraDeVerdad(nucleo: string, lexico: Lexico): boolean {
  const n = normalizarPalabra(nucleo)
  if (SIMBOLOS.has(n) || UNIDADES.has(n)) return true

  // Una letra sola casi nunca es una palabra acá: lo que hay es "C LA VOS" y
  // "P LAS TICO". Las excepciones están enumeradas y son pocas.
  if (n.length === 1) return LETRAS_QUE_SON_PALABRA.has(n)

  // Dos letras: solo las que de verdad se usan sueltas.
  if (n.length === 2) return DE_DOS_LETRAS_QUE_SON_PALABRA.has(n)

  return lexico.esDelDiccionario(n)
}

function partir(texto: string): Pieza[] {
  return texto.split(/\s+/).filter(Boolean).map((original) => {
    const m = CON_NUCLEO.exec(original)
    if (!m) return { original, prefijo: original, nucleo: '', sufijo: '' }
    return { original, prefijo: m[1]!, nucleo: m[2]!, sufijo: m[3]! }
  })
}

/** El coste de unir estas piezas, o `null` si unirlas no está permitido. */
function costeDeUnir(piezas: Pieza[], lexico: Lexico): number | null {
  if (piezas.length === 1) {
    const p = piezas[0]!
    if (p.nucleo === '') return COSTE.palabraSola
    return esPalabraDeVerdad(p.nucleo, lexico) ? COSTE.palabraSola : COSTE.fragmentoSuelto
  }

  // Qué piezas se pueden pegar:
  //
  //  - la primera puede traer algo adelante ("C/COR" + "TA" = "C/CORTA") y la
  //    última algo atrás, pero por el medio no puede haber nada pegado: un
  //    punto en el medio es una abreviatura, no un corte;
  //  - **ninguna puede traer dígitos pegados**. "1M" y "A" son dos cosas
  //    distintas aunque estén al lado, y pegarlas daba "1MA".
  const sePuedenPegar = piezas.every(
    (p, i) =>
      p.nucleo !== '' &&
      !TIENE_DIGITO.test(p.prefijo) &&
      !TIENE_DIGITO.test(p.sufijo) &&
      (i === 0 || p.prefijo === '') &&
      (i === piezas.length - 1 || p.sufijo === ''),
  )
  if (!sePuedenPegar) return null

  // Un símbolo no se pega nunca: "X" y "MT" no forman "XMT".
  if (piezas.some((p) => SIMBOLOS.has(normalizarPalabra(p.nucleo)))) return null

  const unida = normalizarPalabra(piezas.map((p) => p.nucleo).join(''))
  const enDiccionario = lexico.esDelDiccionario(unida)
  const veces = lexico.vecesEnLaLista(unida)
  const todasSonPalabras = piezas.every((p) => esPalabraDeVerdad(p.nucleo, lexico))

  if (todasSonPalabras) {
    // Ninguna parte es un fragmento, así que la frase bien podría ser
    // legítima: "MECHA COPA", "GAS NATURAL", "MEDIA CAÑA". Para unirla hace
    // falta que la lista misma la escriba junta varias veces, y eso solo pasa
    // cuando lo partido es el error: "PIEZAS" aparece 81 veces junta contra
    // 46 partida, mientras que "MECHACOPA" no aparece nunca.
    //
    // El diccionario no alcanza acá: tiene "pieza" pero no "piezas", y buena
    // parte de la lista está en plural.
    return veces >= MINIMO_PARA_CREERLE ? COSTE.unionBienAtestiguada : null
  }

  if (enDiccionario) return COSTE.unionDeDiccionario
  if (veces >= MINIMO_PARA_CREERLE) return COSTE.unionDeLaLista
  return null
}

/** Cuántas piezas seguidas se pueden llegar a unir. Más que esto es ruido. */
const MAXIMO_DE_PIEZAS = 4

export interface ResultadoUnion {
  texto: string
  cambio: boolean
  /** Pedazos que quedaron sueltos: no son palabras y no se pudieron unir. */
  fragmentosSinResolver: string[]
}

/**
 * Une las palabras partidas de un texto.
 *
 * Prueba todas las formas de agrupar piezas consecutivas y se queda con la de
 * menor coste. No es fuerza bruta: se resuelve con programación dinámica, así
 * que es lineal en la cantidad de palabras.
 *
 * Que sea una búsqueda del mínimo y no una serie de reglas en cascada importa
 * para los cortes en tres pedazos: "C LA VOS" mirado de a dos daría "CLA" y
 * "VOS", que son dos cosas que existen; mirado entero da "CLAVOS", que cuesta
 * menos porque es una sola palabra del diccionario.
 */
export function unirPalabrasPartidas(texto: string, lexico: Lexico): ResultadoUnion {
  const piezas = partir(texto)
  if (piezas.length === 0) return { texto, cambio: false, fragmentosSinResolver: [] }

  const n = piezas.length
  const INFINITO = Number.POSITIVE_INFINITY
  const coste = new Array<number>(n + 1).fill(INFINITO)
  const desde = new Array<number>(n + 1).fill(0)
  coste[0] = 0

  for (let hasta = 1; hasta <= n; hasta++) {
    for (let inicio = Math.max(0, hasta - MAXIMO_DE_PIEZAS); inicio < hasta; inicio++) {
      if (coste[inicio] === INFINITO) continue
      const c = costeDeUnir(piezas.slice(inicio, hasta), lexico)
      if (c === null) continue
      const total = coste[inicio]! + c
      if (total < coste[hasta]!) {
        coste[hasta] = total
        desde[hasta] = inicio
      }
    }
  }

  // Reconstrucción desde el final. Si algún tramo quedó sin camino posible
  // —no debería, porque una pieza sola siempre se permite— se devuelve el
  // texto tal cual en vez de inventar algo.
  if (coste[n] === INFINITO) return { texto, cambio: false, fragmentosSinResolver: [] }

  const grupos: Pieza[][] = []
  for (let hasta = n; hasta > 0; hasta = desde[hasta]!) {
    grupos.unshift(piezas.slice(desde[hasta]!, hasta))
  }

  const palabras = grupos.map((g) =>
    g.length === 1
      ? g[0]!.original
      : g[0]!.prefijo + g.map((p) => p.nucleo).join('') + g[g.length - 1]!.sufijo,
  )

  const fragmentosSinResolver = grupos
    .filter((g) => g.length === 1 && g[0]!.nucleo !== '' && !esPalabraDeVerdad(g[0]!.nucleo, lexico))
    .map((g) => g[0]!.nucleo)

  const resultado = palabras.join(' ')
  return { texto: resultado, cambio: resultado !== texto, fragmentosSinResolver }
}

/**
 * Arma el léxico a partir del diccionario y de la lista misma.
 *
 * La lista aporta lo que ningún diccionario tiene: las marcas y la jerga del
 * rubro. EMTOP, KALOP, WIDIA, PPN y SDS no son palabras del español, pero
 * aparecen escritas juntas decenas de veces y eso alcanza para saber que así
 * se escriben.
 */
export function construirLexico(
  palabrasDelDiccionario: Iterable<string>,
  textosDeLaLista: Iterable<string>,
): Lexico {
  const diccionario = new Set<string>()
  for (const p of palabrasDelDiccionario) diccionario.add(normalizarPalabra(p))

  const enLaLista = new Map<string, number>()
  for (const texto of textosDeLaLista) {
    for (const bruto of texto.split(/\s+/)) {
      if (!SOLO_LETRAS.test(bruto)) continue
      const n = normalizarPalabra(bruto)
      enLaLista.set(n, (enLaLista.get(n) ?? 0) + 1)
    }
  }

  return {
    esDelDiccionario: (p) => diccionario.has(normalizarPalabra(p)),
    vecesEnLaLista: (p) => enLaLista.get(normalizarPalabra(p)) ?? 0,
  }
}

/**
 * Reconoce la marca dentro del nombre de un producto.
 *
 * La planilla de la ferretería no tiene columna de marca: cuando está, viene
 * escrita en el nombre ("DISCO DIAMANTADO 4 1/2 PAROLL AMARILLO",
 * "CINTA AISLADORA TACSA 10 mt."). En la mayoría de los artículos directamente
 * no está, así que esta función devuelve null seguido y eso es lo correcto: es
 * preferible una celda vacía a una marca inventada.
 *
 * La lista es editable a mano y crece con el uso. No se deduce ni se adivina:
 * un nombre que no nombra una marca conocida no tiene marca.
 */

/**
 * Líneas de producto que identifican a una marca.
 *
 * "Sikaseal", "Sikacryl" y "Sikaflex" son productos de Sika, pero el límite de
 * palabra —que es lo que evita los falsos positivos— no los reconoce a partir
 * de "Sika". Se nombran aparte en vez de aflojar el límite, porque aflojarlo
 * haría que "3M" volviera a matchear "3MM".
 */
const ALIAS: Record<string, string> = {
  Sikaseal: 'Sika',
  Sikacryl: 'Sika',
  Sikaflex: 'Sika',
  Sikabond: 'Sika',
  Sikadur: 'Sika',

  // Abreviaturas con las que la planilla anota la marca en la columna de
  // proveedores: "SANTA J. / ferrobase" es una espátula Santa Juana comprada
  // a Ferrobase.
  'Santa J': 'Santa Juana',
  'Sta Juana': 'Santa Juana',
  'Sta J': 'Santa Juana',
  'Black and Deker': 'Black & Decker',
  'Black Deker': 'Black & Decker',

  // La planilla le come la te: los discos diamantados amarillos dicen
  // "PAROLL" en ocho renglones y "PATROLL" en los demás. Es la misma marca.
  Paroll: 'Patroll',
  // Y a Ruhlmann le come una ene.
  Ruhlman: 'Ruhlmann',
}

/**
 * Marcas verificadas contra el catálogo real.
 *
 * Quedan afuera a propósito las palabras que también son de uso común —"total",
 * "neo"— porque reconocerlas llenaría la columna de marcas falsas. Agregar una
 * marca nueva es sumarla acá.
 */
export const MARCAS_CONOCIDAS = [
  '3M',
  'Herracor',
  'Awaduc',
  'Bahco',
  'Black & Decker',
  'Bosch',
  'Bremen',
  'Brogas',
  'Candex',
  'Ciocca',
  'Crossmaster',
  'Dema',
  'Dowen Pagio',
  'Drago',
  'Duratop',
  'Einhell',
  'Emtop',
  'Ferrum',
  'Fischer',
  'Gamma',
  'Genrod',
  'Giant',
  'Ideal',
  'Ingco',
  'Kallay',
  'Kalop',
  'Karcher',
  'Llusa',
  'Lusqtoff',
  'Makita',
  'Mitofix',
  'Neike',
  'Nicolls',
  'Parker',
  'Patrol',
  'Patroll',
  'Pelopincho',
  'Piazza',
  'Poxipol',
  'Prive',
  'Python',
  'Rotoplas',
  'Ruhlmann',
  'Sabatino',
  'Santa Juana',
  'Scotch',
  'Secur',
  'Sigas',
  'Sika',
  'Skil',
  'Stanley',
  'Suprabond',
  'Tacsa',
  'Tesa',
  'Tigre',
  'Tossal',
  'Trabex',
  'Tramontina',
  'Truper',
  'Tylolit',
  'Tyrolit',
  'Venturo',
  'Vulcano',
] as const

/**
 * Arma el patrón de una marca tolerando los espacios que la planilla mete
 * adentro de las palabras: "HERRA COR" y "HERRACOR" son la misma marca.
 *
 * Los límites de palabra son lo que evita los falsos positivos, y no son un
 * detalle: sin ellos "3M" matchea "3MM" y "NEO" matchea "NEUMATICO". Buscando
 * por subcadena, el 3M aparecía en 77 productos cuando en realidad está en
 * una fracción de esos.
 */
function letrasDe(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[^a-z0-9&]/g, '')
    .split('')
    .map((c) => (c === '&' ? '\\s*(?:&|y)\\s*' : c))
    .join('\\s*')
}

function patronDeMarca(marca: string): RegExp {
  return new RegExp(`(?<![a-z0-9])${letrasDe(marca)}(?![a-z0-9])`, 'i')
}

/**
 * Todas las formas con las que se escribe cada marca: su nombre y sus alias.
 *
 * Hace falta para poder SACARLA del texto. Buscándola solo por su nombre
 * resuelto, "SANTA J." se reconocía como Santa Juana pero no se podía sacar,
 * porque el patrón de "Santa Juana" no encaja en "SANTA J.".
 */
const FORMAS_POR_MARCA = new Map<string, string[]>()
for (const marca of MARCAS_CONOCIDAS) FORMAS_POR_MARCA.set(marca, [letrasDe(marca)])
for (const [alias, marca] of Object.entries(ALIAS)) {
  FORMAS_POR_MARCA.set(marca, [...(FORMAS_POR_MARCA.get(marca) ?? []), letrasDe(alias)])
}

/**
 * Con qué letras se escribe cada marca, para reconocerla venga como venga.
 *
 * Es la misma tabla de arriba vista al revés: de la forma escrita a la
 * marca buena.
 */
const MARCA_POR_LETRAS = new Map<string, string>()
const soloLetras = (texto: string) => texto.toLowerCase().replace(/[^a-z0-9]/g, '')
for (const marca of MARCAS_CONOCIDAS) MARCA_POR_LETRAS.set(soloLetras(marca), marca)
for (const [alias, madre] of Object.entries(ALIAS)) MARCA_POR_LETRAS.set(soloLetras(alias), madre)

/**
 * La forma buena de una marca escrita de cualquier manera.
 *
 * Devuelve la marca tal cual si ya está bien escrita, la madre si lo que
 * llega es un alias --"Sikaflex" es Sika, "Paroll" es Patroll-- y `null` si
 * no la reconoce.
 *
 * El `null` NO quiere decir "borrala": quiere decir que esta tabla no sabe
 * nada de esa marca, que es distinto. Hay marcas cargadas a mano que no
 * están acá y no por eso están mal escritas.
 */
export function marcaCanonica(marca: string | null): string | null {
  if (marca === null) return null
  return MARCA_POR_LETRAS.get(soloLetras(marca)) ?? null
}

const PATRONES: ReadonlyArray<readonly [string, RegExp]> = [
  ...MARCAS_CONOCIDAS.map((m) => [m, patronDeMarca(m)] as const),
  // Los alias se resuelven a la marca madre: lo que importa en la columna es
  // "Sika", no la línea concreta.
  ...Object.entries(ALIAS).map(([linea, marca]) => [marca, patronDeMarca(linea)] as const),
]

/**
 * Devuelve la marca del producto, o null si el nombre no nombra ninguna
 * conocida.
 *
 * Cuando encajan varias —"PATROL" y "PATROLL" son prefijo una de la otra— gana
 * la más larga, que es la más específica.
 */
export function extraerMarca(nombre: string): string | null {
  if (!nombre) return null

  let mejor: string | null = null
  for (const [marca, patron] of PATRONES) {
    if (!patron.test(nombre)) continue
    if (!mejor || marca.length > mejor.length) mejor = marca
  }
  return mejor
}

/**
 * Todas las marcas que nombra el producto, de la más específica a la menos.
 *
 * Son como mucho dos: un artículo puede traer la marca propia y la de quien
 * lo distribuye, pero más que eso ya es que el nombre arrastró basura.
 */
export function extraerMarcas(nombre: string, tope = 2): string[] {
  if (!nombre) return []

  const encontradas = new Set<string>()
  for (const [marca, patron] of PATRONES) {
    if (patron.test(nombre)) encontradas.add(marca)
  }

  // La más larga primero: cuando "Patrol" y "Patroll" encajan las dos, la
  // específica es la larga.
  return [...encontradas].sort((a, b) => b.length - a.length).slice(0, tope)
}

/**
 * Saca del nombre las marcas que ya quedaron en su columna.
 *
 * "LLAVE AJUSTABLE DE 6 PULGADAS EMTOP" con la marca en su columna no tiene
 * por qué repetirla en el nombre: ocupa lugar en una lista que se lee de
 * corrido y no agrega nada.
 *
 * Dos cuidados que vienen de mirar los nombres reales:
 *
 *  - **"TIPO YALE" no se toca.** Ahí la marca no dice quién lo fabrica sino a
 *    qué se parece, y sacarla deja "TIPO" solo.
 *  - **El "REF" de adelante se va con ella.** "451697 REF tossal" quiere decir
 *    "referencia Tossal"; sacando solo la marca queda un "REF" colgado.
 *
 * Si al sacarlas no queda un nombre con sentido, se devuelve el original: un
 * nombre feo es mejor que un renglón que no se entiende.
 */
/**
 * Saca las marcas del texto, sin red de seguridad.
 *
 * La usa quien ya sabe que lo que queda puede ser nada: al leer la columna
 * de proveedores, un trozo que es SOLO la marca tiene que quedar vacío para
 * poder distinguirlo de un proveedor.
 */
export function sacarMarcas(nombre: string, marcas: readonly string[]): string {
  let limpio = nombre

  for (const marca of marcas) {
    // Las formas largas primero: sacando "Santa J" antes que "Santa Juana",
    // quedaría colgado el "uana".
    const formas = [...(FORMAS_POR_MARCA.get(marca) ?? [letrasDe(marca)])].sort(
      (a, b) => b.length - a.length,
    )
    for (const letras of formas) {
      limpio = limpio.replace(
        new RegExp(
          String.raw`(?<!\btipo\s)(?<![a-z0-9])(?:\bref\.?\s+|\bmarca\s+)?` +
            letras +
            String.raw`(?![a-z0-9])`,
          'gi',
        ),
        ' ',
      )
    }
  }

  return limpio
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/[\s.,;:/-]+$/, '')
    .replace(/^[\s.,;:/-]+/, '')
    .trim()
}

/**
 * Saca las marcas del nombre de un producto, con red.
 *
 * Si al sacarlas no queda un nombre con letras, se devuelve el original:
 * "TRABEX 6625" sin la marca es "6625", que en la lista no se entiende.
 */
export function quitarMarcas(nombre: string, marcas: readonly string[]): string {
  const limpio = sacarMarcas(nombre, marcas)
  const letrasQueQuedan = limpio.replace(/[^a-zA-ZáéíóúñÁÉÍÓÚÑ]/g, '').length
  return letrasQueQuedan >= 3 ? limpio : nombre
}

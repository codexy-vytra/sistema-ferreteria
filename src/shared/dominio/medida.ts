/**
 * Extrae la medida de un nombre de producto.
 *
 * La planilla de la ferretería no tiene columna de medida: está metida adentro
 * del nombre, que es como la escribe quien carga la lista. "CAÑO EPOXI 1/2",
 * "TIRAFONDOS 1/4 X 1", "LATEX 4LT", "BOLSAS ESCOMBRO X 10U. 45 X 0,65".
 *
 * Sacarla a su propia columna sirve para leer la tabla de un vistazo y, más
 * adelante, para filtrar por medida.
 *
 * La regla para no inventar: un número suelto NO es una medida. "346005" es un
 * código de proveedor y "01-1134" un modelo. Para que algo cuente tiene que
 * tener una señal: una fracción, una unidad conocida, una cadena de
 * dimensiones con X, o un numeral tipo N#14.
 */

/**
 * Unidades que de verdad aparecen en una ferretería.
 *
 * Van las abreviadas y las escritas en palabra, porque la planilla usa las dos
 * ("2 KILOS", "4LT"). El orden importa: las largas primero, para que `kilos`
 * no quede cortado en `kg`.
 */
const UNIDADES = String.raw`kilos|kilo|litros|litro|metros|metro|pulgadas|pulgada|pulg|mm|cm|mts|mt|m2|kgs|kg|grs|gr|lts|lt|cc|ml|un|hp|m|l|g|u|w|v|"`

/** Un número: entero o decimal, con coma o punto. */
const NUM = String.raw`\d+(?:[.,]\d+)?`

/**
 * Una fracción, con o sin entero delante: "1/2", "1 1/4", "5/16", "3/32".
 *
 * Como mucho dos dígitos por lado, y con los bordes cerrados.
 *
 * Sin el tope, "175025/175007" —dos códigos de proveedor separados por una
 * barra— se leía como fracción. Y sin cerrar los bordes seguía fallando: el
 * patrón encontraba "25/17" ADENTRO del código. En ferretería no hay
 * fracciones de seis cifras ni fracciones que empiecen en medio de un número.
 */
const FRACCION = String.raw`(?<![\d/.,])(?:\d{1,2}\s+)?\d{1,2}\s*\/\s*\d{1,2}(?![\d/.,])`

/**
 * Los patrones se prueban en orden y el primero que encaja define el fragmento.
 * Van de más específico a menos para que una cadena de dimensiones no quede
 * partida en pedazos sueltos.
 */
const PATRONES: RegExp[] = [
  // Cadena de dimensiones: "115 X 1,6 X 22", "45 X 0,65", "1/4 X 1 1/2"
  new RegExp(
    String.raw`(?:${FRACCION}|${NUM})\s*(?:${UNIDADES})?\s*[x×]\s*(?:${FRACCION}|${NUM})\s*(?:${UNIDADES})?(?:\s*[x×]\s*(?:${FRACCION}|${NUM})\s*(?:${UNIDADES})?)*`,
    'i',
  ),
  // Fracción con pulgadas: '3/4"', '1 1/2 pulg'
  new RegExp(String.raw`${FRACCION}\s*(?:"|pulg\.?|pulgadas?)?`, 'i'),
  // Número con unidad: "4LT", "75MM", "0.40 mts", "X 10U"
  new RegExp(String.raw`${NUM}\s*(?:${UNIDADES})\b\.?`, 'i'),
  // Numeral: "N#14", "Nº8", "N 10"
  new RegExp(String.raw`n\s*[º°#]\s*\d+`, 'i'),
]

/**
 * Anotaciones de trabajo que la planilla mete adentro del nombre y que NO son
 * medidas.
 *
 * La peor es "C/ 1/2 IVA" —con medio IVA—: su "1/2" se leía como la medida del
 * producto y además tapaba la de verdad, dejando una garrafa de 2 kilos
 * anotada como de 1/2. Se recortan antes de buscar.
 */
const ANOTACIONES: RegExp[] = [
  /c\s*\/\s*1\s*\/\s*2\s*iva/gi,
  /[cs]\s*\/\s*iva/gi,
  /\+\s*iva/gi,
  /\(\s*actualizar[^)]*\)/gi,
]

function quitarAnotaciones(nombre: string): string {
  return ANOTACIONES.reduce((texto, patron) => texto.replace(patron, ' '), nombre)
}

/** Normaliza el fragmento encontrado para que la columna quede pareja. */
function limpiar(fragmento: string): string {
  return fragmento
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*([x×])\s*/gi, ' x ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*([º°#])\s*/g, '$1')
    .replace(/[.,;:]+$/, '')
    .trim()
}

/**
 * Devuelve la medida del producto, o null si el nombre no tiene ninguna.
 *
 * Se queda con el fragmento MÁS LARGO entre los que encajan: en
 * "BOLSAS ESCOMBRO X 10U. 45 X 0,65" interesa "45 x 0,65", que describe la
 * bolsa, y no "10U", que es cuántas vienen.
 */
export function extraerMedida(nombreCrudo: string): string | null {
  if (!nombreCrudo) return null
  const nombre = quitarAnotaciones(nombreCrudo)

  let mejor: string | null = null

  for (const patron of PATRONES) {
    // La bandera global se arma acá para no arrastrar `lastIndex` entre llamadas:
    // un RegExp con /g guarda estado y devolvería resultados distintos según
    // cuántas veces se lo usó antes.
    const global = new RegExp(patron.source, 'gi')
    for (const coincidencia of nombre.matchAll(global)) {
      const limpio = limpiar(coincidencia[0])
      if (limpio.length < 2) continue
      // Un número pelado sin ninguna señal no es una medida: es un código.
      if (/^\d+$/.test(limpio)) continue
      if (!mejor || limpio.length > mejor.length) mejor = limpio
    }
    if (mejor) break
  }

  // Más de 24 caracteres ya no es una medida, es media descripción.
  return mejor && mejor.length <= 24 ? mejor : null
}

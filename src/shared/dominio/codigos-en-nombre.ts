/**
 * Separa del nombre los códigos que quedaron pegados adentro.
 *
 * La planilla acumula códigos en la misma celda del nombre: "TEE 1 PPN 024197",
 * "CUERITO DE 3/4 COMP. 412013", "ANAFE GAS BUTANO VALIJA brogas 01-1134",
 * "DISCOS 178 X 1,6 X 22 SECUR METAL 01-813". Son códigos de proveedor o de
 * fábrica que alguien fue anotando al lado.
 *
 * Mezclados con el nombre ensucian la lista y no se pueden usar para nada.
 * Separados, el nombre se lee limpio y los códigos quedan a mano para cuando
 * haya que pedirle el artículo al proveedor.
 *
 * El nombre original NO se toca en la base: esto describe cómo mostrarlo.
 */

/**
 * Las formas que tiene un código y una palabra no.
 *
 * El umbral de 5 dígitos para los numéricos puros es deliberado: con 4 se
 * empezaban a comer medidas reales como el "2200" de un soplete o el "1134" de
 * un modelo. Un número de 5 cifras o más, suelto en un nombre de ferretería,
 * es un código.
 */
const FORMAS_DE_CODIGO: RegExp[] = [
  /\b\d{5,}\b/g, // 024197, 130001, 548919
  /\b\d{2,}-\d{2,}\b/g, // 01-1134, 01-813
  /\b[A-Z]{2,4}-\d{2,}\b/g, // RIO-144, RIO-230

  /**
   * Los códigos de Emtop, que empiezan con `ET-`.
   *
   * Son 73 en la lista y no los agarraba ninguna de las formas de arriba:
   * después del guion vienen letras antes que números —"ET-EMKK1181",
   * "ET-ETCR6001"— y la forma `XX-\d{2,}` pide que el guion esté seguido de
   * dígitos.
   */
  // El sufijo con punto existe y es parte del código: "ET-ESGN35001.4".
  /\bET-[A-Z0-9]{4,}(?:\.\d+)?\b/gi,

  /**
   * Códigos de seis caracteres que arrancan con letras y siguen con números:
   * GHE230, NEI312, DIL305, SC4506, ALI104.
   *
   * Se exige ese orden, y no "seis alfanuméricos cualesquiera", porque al
   * revés se comen medidas: "360X60" es una rueda de carretilla y "1000gr"
   * es un pote de grasa, y los dos son seis caracteres alfanuméricos.
   */
  /\b[A-Z]{2,4}\d{2,4}\b/g,
]

/**
 * Longitud exacta de la forma "letras + números".
 *
 * Es la que usa la lista y acotarla evita que se lleve puestos modelos y
 * medidas más largos, como "ERWH0121" o "MARX121".
 */
const LARGO_DE_CODIGO_ALFANUMERICO = 6

export interface NombreSeparado {
  /** El nombre sin los códigos, que es lo que se muestra. */
  nombre: string
  /** Los códigos encontrados, en el orden en que aparecían. */
  codigos: string[]
}

export function separarCodigos(nombreCrudo: string): NombreSeparado {
  const original = nombreCrudo.trim()
  if (!original) return { nombre: '', codigos: [] }

  const codigos: string[] = []
  let limpio = original

  for (const forma of FORMAS_DE_CODIGO) {
    // El "cod." que anuncia al código se va con él: sacando solo el número,
    // "c/ encend. cod. ET-EMFG1602" quedaba como "c/ encend. cod".
    const conAnuncio = String.raw`(?:\bcod(?:\.|igo)?\s*\.?\s*)?` + forma.source

    limpio = limpio.replace(new RegExp(conAnuncio, forma.flags), (encontrado) => {
      const codigo = encontrado.replace(/^\s*cod(\.|igo)?\s*\.?\s*/i, '')

      // La forma "letras + números" solo vale con el largo exacto de la lista.
      if (/^[A-Za-z]{2,4}\d{2,4}$/.test(codigo) && codigo.length !== LARGO_DE_CODIGO_ALFANUMERICO) {
        return encontrado
      }
      if (!codigos.includes(codigo)) codigos.push(codigo)
      return ' '
    })
  }

  limpio = limpio
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:/-]+$/, '')
    .trim()

  // Si al sacar los códigos no queda nombre, es que el "nombre" ERA el código.
  // En ese caso se deja todo como estaba: mejor un código a la vista que un
  // renglón vacío.
  if (limpio.replace(/[^a-zA-Z0-9]/g, '').length < 3) {
    return { nombre: original, codigos: [] }
  }

  return { nombre: limpio, codigos }
}

/**
 * Saca el "cod." que quedó colgado sin su código.
 *
 * Pasa con los nombres a los que ya se les sacó el código antes de que
 * `separarCodigos` aprendiera a llevarse también la palabra que lo anuncia:
 * "SOPLETE c/ encend. cod" es lo que quedó de "... cod. ET-EMFG1602".
 *
 * Solo se saca si está al final. En el medio, "COD" es un codo de PVC.
 */
export function sacarAnuncioDeCodigoHuerfano(nombre: string): string {
  const limpio = nombre.replace(/[\s.,;:-]*\bcod(?:\.|igo)?\s*\.?\s*$/i, '').trim()
  return limpio.replace(/[^a-zA-Z0-9]/g, '').length >= 3 ? limpio : nombre
}

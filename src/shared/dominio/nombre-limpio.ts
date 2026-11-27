import { normalizarTexto, sinEspacios } from './texto-busqueda'

/**
 * Deja el nombre del artículo como se lee en la lista.
 *
 * Dos cosas le sobran al nombre que trae la planilla:
 *
 *  - **La medida, que ya tiene su columna.** "DISCO DE 4 1/2 CADENA
 *    MOTOSIERRA" al lado de una columna que dice "4 1/2" escribe el dato dos
 *    veces, y lo que se come es el ancho: el nombre se corta justo donde
 *    estaba lo que distingue al artículo del de al lado.
 *  - **Las abreviaturas.** "13DTES" es "13 DIENTES". La planilla se escribió
 *    para que entrara en una celda angosta; la pantalla no tiene ese
 *    problema, y quien busca escribe la palabra entera.
 *
 * Las dos son conservadoras a propósito: ante la duda, el nombre queda como
 * estaba. Un nombre feo se lee; uno mutilado no se entiende.
 */

/**
 * Abreviaturas que se escriben enteras.
 *
 * Solo las que tienen UNA lectura posible en una ferretería. Quedan afuera a
 * propósito las ambiguas: "EXT" es exterior o extensible, "REF" es reforzado
 * o referencia, "MET" es metal o métrica, "COD" es codo o código. Expandir
 * una mal es peor que dejarla corta, porque el nombre pasa a decir algo que
 * no es.
 *
 * Tampoco se tocan las unidades —MM, MTS, KG, GR, W—: esas son medida, y la
 * medida tiene su propia columna.
 *
 * "MH" y "PH" se dejan igual aunque no sean ambiguas: son la notación del
 * oficio. Nadie pide un codo "macho hembra", pide un codo MH.
 */
const ABREVIATURAS = new Map<string, string>([
  ['DTES', 'DIENTES'],
  ['DTS', 'DIENTES'],
  ['PZAS', 'PIEZAS'],
  ['PZS', 'PIEZAS'],
  ['PLAST', 'PLASTICO'],
  ['BCE', 'BRONCE'],
  ['BCO', 'BLANCO'],
  ['BCA', 'BLANCA'],
  ['BCAS', 'BLANCAS'],
  ['NGRO', 'NEGRO'],
  ['NGRA', 'NEGRA'],
  ['GDE', 'GRANDE'],
  ['ALUM', 'ALUMINIO'],
  ['DOB', 'DOBLE'],
  ['PTA', 'PUNTA'],
  ['PTAS', 'PUNTAS'],
  ['UNID', 'UNIDAD'],
  ['ESM', 'ESMERIL'],
  ['RAP', 'RAPIDO'],
  ['LAMP', 'LAMPARA'],
  ['CAB', 'CABEZA'],
  ['COMB', 'COMBINADA'],
  ['GALV', 'GALVANIZADO'],
  ['CROM', 'CROMADO'],
  ['REDOND', 'REDONDO'],
  ['CUADR', 'CUADRADO'],
])

/** Las que arrastran un punto: "PLAST." es la misma abreviatura. */
const CON_PUNTO = /^([A-ZÑa-zñ]+)\.$/

/**
 * Escribe enteras las abreviaturas conocidas.
 *
 * También separa la palabra del número que la planilla le pegó adelante:
 * "13DTES" son dos cosas, y pegadas no las encuentra ni el buscador.
 */
export function expandirAbreviaturas(nombre: string): string {
  const separado = nombre.replace(/(\d)([A-Za-zÑñ]{2,})/g, (todo, n: string, palabra: string) =>
    ABREVIATURAS.has(palabra.toUpperCase()) ? `${n} ${palabra}` : todo,
  )

  return separado
    .split(' ')
    .map((p) => {
      const conPunto = CON_PUNTO.exec(p)
      const limpio = (conPunto?.[1] ?? p).toUpperCase()
      const entera = ABREVIATURAS.get(limpio)
      if (!entera) return p
      // Se respeta cómo estaba escrita: la lista mezcla mayúsculas y
      // minúsculas y cambiarlo haría ruido en el diff de la revisión.
      return (conPunto?.[1] ?? p) === limpio ? entera : entera.toLowerCase()
    })
    .join(' ')
}

/** Los pedacitos comparables de un texto, conservando el original. */
function enPedazos(texto: string): { crudo: string; llave: string }[] {
  return texto
    .split(/\s+/)
    .filter(Boolean)
    .map((crudo) => ({ crudo, llave: sinEspacios(normalizarTexto(crudo)).replace(/["'.]/g, '') }))
}

/**
 * Lo que une la medida con el resto y se queda huérfano al sacarla.
 *
 * "DISCO DE 4 1/2 CADENA" sin la medida es "DISCO DE CADENA", que suena a
 * otra cosa. El "de" era de la medida y se va con ella.
 */
const ATA_LA_MEDIDA = new Set(['de', 'x', 'por'])

/**
 * Deja los paréntesis emparejados.
 *
 * La medida a veces venía adentro de uno: "CERR. CORREDIZA (325 X 26 )" sin
 * la medida queda con el paréntesis colgando. Se saca el que quedó sin
 * pareja y el que quedó vacío.
 */
function cerrarParentesis(texto: string): string {
  const t = texto.replace(/\(\s*\)/g, ' ')
  let abiertos = 0
  let salida = ''
  for (const c of t) {
    if (c === '(') abiertos++
    else if (c === ')') {
      // Un cierre sin apertura es el que dejó la medida al irse.
      if (abiertos === 0) continue
      abiertos--
    }
    salida += c
  }
  // Y al revés: una apertura que se quedó sin cierre.
  if (abiertos > 0) {
    for (let i = salida.length - 1; i >= 0 && abiertos > 0; i--) {
      if (salida[i] === '(') {
        salida = salida.slice(0, i) + salida.slice(i + 1)
        abiertos--
      }
    }
  }
  return salida.replace(/\s+/g, ' ')
}

/**
 * Saca del nombre la medida que ya está en su columna.
 *
 * Devuelve el nombre igual si no la encuentra o si lo que quedaría no se
 * entiende: antes que un nombre mutilado, el nombre largo.
 */
export function sacarMedida(nombre: string, medida: string | null): string {
  if (!medida) return nombre

  const buscada = enPedazos(medida).map((p) => p.llave)
  if (buscada.length === 0) return nombre

  // Se sacan TODAS las veces que aparece, no la primera.
  //
  // La planilla repite la medida adentro del mismo nombre más de una vez
  // ("GRAMPA 1/2 OMEGA 1/2"). Sacando una sola, volver a correr el script
  // sacaba la siguiente y el catálogo cambiaba en cada corrida: un script
  // que se vuelve a correr tiene que dar siempre lo mismo.
  let pedazos = enPedazos(nombre)
  let saco = false
  for (;;) {
    let desde = -1
    for (let i = 0; i + buscada.length <= pedazos.length; i++) {
      if (buscada.every((b, j) => pedazos[i + j]!.llave === b)) {
        desde = i
        break
      }
    }
    if (desde === -1) break

    const antes = pedazos.slice(0, desde)
    // El conector que ataba la medida se va con ella.
    if (antes.length > 0 && ATA_LA_MEDIDA.has(antes[antes.length - 1]!.llave)) antes.pop()
    pedazos = [...antes, ...pedazos.slice(desde + buscada.length)]
    saco = true
  }
  if (!saco) return nombre

  const quedan = pedazos
  const limpio = cerrarParentesis(
    quedan
      .map((p) => p.crudo)
      .join(' ')
      .replace(/\s+/g, ' '),
  )
    .replace(/^[\s.,;:/x-]+/i, '')
    .replace(/[\s.,;:/-]+$/, '')
    .trim()

  // Si lo que queda no alcanza para nombrar nada, se deja como estaba.
  const letras = limpio.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '').length
  return letras >= 3 ? limpio : nombre
}

/** El nombre listo para la lista: sin la medida repetida y sin abreviar. */
export function nombreParaLaLista(nombre: string, medida: string | null): string {
  return expandirAbreviaturas(sacarMedida(nombre, medida))
}

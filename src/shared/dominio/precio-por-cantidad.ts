/**
 * Los artículos que se venden de a diez y también por bolsita.
 *
 * La tornillería tiene dos precios y la planilla los escribe como dos
 * renglones distintos: el mismo tornillo aparece una vez a precio por 10
 * unidades y otra vez, cincuenta filas más abajo, a precio por bolsita de
 * 100 o 200.
 *
 * En el mostrador eso es un estorbo: el vendedor busca "tornillo 6 x 1" y le
 * salen dos renglones iguales con precios que se llevan veinte veces, y
 * tiene que acordarse de cuál era cuál. Son el MISMO artículo a dos
 * cantidades, y así hay que mostrarlo.
 *
 * La planilla lo anota de dos maneras y las dos se leen acá:
 *
 *  - **En el nombre:** "TARUGOS P/DURLOCK X 10 u." y "... X 250 u.".
 *  - **Con un renglón que encabeza el bloque:** "X 10 UNIDADES" arriba de
 *    setenta tornillos, y más abajo "PRECIO POR 200 UNIDADES" arriba de los
 *    mismos setenta.
 */

/**
 * La cantidad pegada al nombre.
 *
 * Pide la palabra de unidad pegada al número para no confundirse con una
 * medida: en "TORNILLO 4 x 1/4" el "x" separa dos medidas, no anuncia una
 * cantidad. En "x10u" sí.
 */
const CANTIDAD = /\(?\s*\bx\s*(\d{1,4})\s*(?:unidades|unid|un|u)\b\.?\s*\)?/i

/** Un renglón que no es un artículo: anuncia el precio de los que siguen. */
const ENCABEZA_BLOQUE = /^\s*(?:precio\s*)?(?:x|por)\s*(\d{1,4})\s*(?:unidades|unid|un|u)\b/i

/** Lo mismo, escrito al revés: "PRECIO X CAJA (FORMULA DE PRECIO X 200U)". */
const ENCABEZA_BLOQUE_ENTRE_PARENTESIS = /precio\s*(?:x|por)\s*(\d{1,4})\s*(?:unidades|unid|un|u)\b/i

/**
 * Separa del texto la cantidad que trae pegada.
 *
 * Devuelve la cantidad y el texto sin ella. Si no la encuentra, devuelve el
 * texto igual y `null`: ante la duda no se toca nada.
 */
export function separarCantidad(texto: string | null): {
  cantidad: number | null
  texto: string | null
} {
  if (!texto) return { cantidad: null, texto }

  const m = CANTIDAD.exec(texto)
  if (!m) return { cantidad: null, texto }

  const cantidad = Number(m[1])
  if (!Number.isFinite(cantidad) || cantidad <= 0) return { cantidad: null, texto }

  const limpio = texto
    .replace(CANTIDAD, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:/x-]+/i, '')
    // El punto final NO se saca: casi siempre es de una abreviatura
    // —"TARUGOS P/DURLOCK ESP."— y sacarlo cambia la palabra.
    .replace(/[\s,;:/-]+$/, '')
    .trim()

  // Si lo que queda no nombra nada, la cantidad ERA el texto: no se separa.
  return limpio.length === 0 ? { cantidad: null, texto } : { cantidad, texto: limpio }
}

/**
 * Si el renglón es un encabezado de bloque, la cantidad que anuncia.
 *
 * "X 10 UNIDADES (LUCAS)" y "PRECIO POR 200 UNIDADES" no son artículos: le
 * ponen precio a los setenta que vienen abajo.
 */
export function cantidadQueEncabeza(nombre: string): number | null {
  const m = ENCABEZA_BLOQUE.exec(nombre) ?? ENCABEZA_BLOQUE_ENTRE_PARENTESIS.exec(nombre)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Cómo se lee una cantidad al lado del precio.
 *
 * Corto a propósito: va abajo del precio, en chico, y compite por el ancho
 * con todo lo demás.
 */
export function comoSeLee(cantidad: number | null): string | null {
  return cantidad === null || cantidad <= 1 ? null : `×${cantidad}`
}

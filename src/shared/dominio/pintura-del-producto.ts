/**
 * Cómo se pinta la celda del producto con el color que le puso la planilla.
 *
 * La planilla pinta sus renglones y ese color agrupa: las telas de esmeril
 * en un verde agua, las cintas de papel en un azul grisáceo, las ofertas en
 * amarillo. Se usa **el mismo tono**, tal cual está en el Excel: aclararlo
 * o apagarlo para que entre en una paleta propia pierde justamente lo que
 * distingue a un verde del de al lado.
 *
 * La letra la dice la planilla cuando se tomó el trabajo de decirla: los
 * renglones de fondo oscuro los escribe en blanco. Donde no dice nada, se
 * elige la que más contraste.
 */

/** Lo que hace falta para dibujar la celda. */
export interface PinturaDelProducto {
  /** El color del Excel, tal cual. */
  fondo: string
  /** Negra o blanca, la que se lea encima. */
  letra: string
}

/** Casi negro en vez de negro puro: el negro puro vibra sobre un color. */
const NEGRA = '#111827'
const BLANCA = '#ffffff'

/**
 * Cómo pintar la celda del producto, o `null` si no lleva color.
 *
 * Devuelve `null` también cuando el valor guardado no es un `#rrggbb`, para
 * que la celda quede sin pintar en vez de dibujar cualquier cosa.
 */
export function pinturaDelProducto(
  color: string | null,
  letraDeLaPlanilla: string | null = null,
): PinturaDelProducto | null {
  if (color === null) return null
  const fondo = color.trim().toLowerCase()
  if (!/^#[0-9a-f]{6}$/.test(fondo)) return null

  // Lo que dice la planilla manda. Sobre el rojo de la cinta antideslizante
  // las dos letras contrastan casi igual --4,08 la negra contra 4,00 la
  // blanca-- así que la cuenta elige la negra por nada y el renglón queda
  // ilegible. Quien pintó la planilla ya miró ese caso.
  const dicha = (letraDeLaPlanilla ?? '').trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(dicha)) return { fondo, letra: dicha }

  // Se comparan los dos contrastes en vez de partir la claridad por un
  // umbral. Un umbral hay que elegirlo, y con los grises del medio elige
  // mal: sobre un gris 50% el negro contrasta más que el blanco, aunque
  // "medio claro" sugiera lo contrario.
  const letra = contraste(fondo, NEGRA) >= contraste(fondo, BLANCA) ? NEGRA : BLANCA
  return { fondo, letra }
}

/** Cuánto se distinguen dos colores, como lo mide la norma de accesibilidad. */
function contraste(a: string, b: string): number {
  const [alta, baja] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (alta! + 0.05) / (baja! + 0.05)
}

/**
 * Qué tan claro se ve un color, de 0 a 1.
 *
 * Es la luminancia relativa de la norma de accesibilidad: no alcanza con
 * promediar los canales, porque el ojo ve el verde mucho más claro que el
 * azul. Un verde y un azul del mismo promedio necesitan letras distintas.
 */
function luminancia(hex: string): number {
  const canal = (desde: number) => {
    const v = parseInt(hex.slice(desde, desde + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
}

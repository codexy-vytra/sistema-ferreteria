/**
 * El color que el producto dice tener.
 *
 * En la planilla el color se marca pintando el fondo del renglón: las cintas
 * de papel azules van en azul, los discos diamantados amarillos en amarillo.
 * Es la forma más rápida de distinguir dos variantes del mismo artículo
 * cuando la lista tiene ocho renglones seguidos que empiezan igual.
 *
 * Acá sale del NOMBRE y no del fondo de la planilla, por dos motivos. El
 * fondo también se usa para otras cosas —el amarillo está en media lista y
 * marca otra cosa— así que no se puede leer sin adivinar cuál es cuál. Y el
 * nombre ya está en la base: no hace falta volver a la planilla cada vez,
 * y un producto que se edite a mano sigue funcionando.
 *
 * No es decoración: es lo único que distingue "CINTA PAPEL AA BLANCA" de
 * "CINTA PAPEL AA AZUL" en un renglón truncado a cuarenta caracteres.
 */

/**
 * Los colores que se reconocen, con el suyo para la pantalla.
 *
 * Quedan afuera a propósito los ambiguos. "CREMA" es más veces una crema
 * limpiadora que un color, y marcar veintitrés productos con un punto que
 * miente es peor que no marcar ninguno.
 *
 * Los acabados metálicos —bronce, cromado, niquelado— sí entran: en una
 * ferretería distinguen dos versiones del mismo herraje, que es exactamente
 * para lo que sirve esto.
 */
export const COLORES: readonly { patron: RegExp; nombre: string; css: string }[] = [
  { patron: /\bblanc[oa]s?\b/i, nombre: 'blanco', css: '#f5f5f5' },
  { patron: /\bnegr[oa]s?\b/i, nombre: 'negro', css: '#2b2b2b' },
  { patron: /\broj[oa]s?\b/i, nombre: 'rojo', css: '#d92d20' },
  { patron: /\bazul(es)?\b/i, nombre: 'azul', css: '#2563eb' },
  { patron: /\bcelestes?\b/i, nombre: 'celeste', css: '#38bdf8' },
  { patron: /\bverdes?\b/i, nombre: 'verde', css: '#16a34a' },
  { patron: /\bamarill[oa]s?\b/i, nombre: 'amarillo', css: '#eab308' },
  { patron: /\bnaranjas?\b/i, nombre: 'naranja', css: '#ea580c' },
  { patron: /\bgris(es)?\b/i, nombre: 'gris', css: '#9ca3af' },
  { patron: /\bmarr[oó]n(es)?\b/i, nombre: 'marrón', css: '#92400e' },
  { patron: /\bviolet[ao]s?\b|\blilas?\b/i, nombre: 'violeta', css: '#7c3aed' },
  { patron: /\brosas?\b|\bfucsias?\b/i, nombre: 'rosa', css: '#ec4899' },
  { patron: /\bbord[oó]\b/i, nombre: 'bordó', css: '#7f1d1d' },
  { patron: /\bbeige\b/i, nombre: 'beige', css: '#d6c7a8' },
  { patron: /\bturques[ao]s?\b/i, nombre: 'turquesa', css: '#14b8a6' },
  // Acabados: distinguen dos versiones del mismo herraje.
  { patron: /\bbronce(ad[oa]s?)?\b/i, nombre: 'bronce', css: '#b08d57' },
  { patron: /\bdorad[oa]s?\b/i, nombre: 'dorado', css: '#d4af37' },
  { patron: /\bcromad[oa]s?\b/i, nombre: 'cromado', css: '#c0c4c8' },
  { patron: /\bniquelad[oa]s?\b|\bn[ií]quel\b/i, nombre: 'niquelado', css: '#aeb4b8' },
  { patron: /\bplatead[oa]s?\b/i, nombre: 'plateado', css: '#b8bcc0' },
  { patron: /\btransparentes?\b|\bcristal\b/i, nombre: 'transparente', css: 'transparent' },
]

export interface ColorDeProducto {
  nombre: string
  css: string
}

/**
 * El color que nombra el producto, si nombra alguno.
 *
 * Se devuelve el PRIMERO de la lista que aparezca y no el primero del texto:
 * así "CAÑO BLANCO C/ TAPA NEGRA" queda marcado como blanco, que es el color
 * del caño. El orden de la tabla es el de lo que manda.
 */
export function colorDelProducto(nombre: string): ColorDeProducto | null {
  for (const c of COLORES) {
    if (c.patron.test(nombre)) return { nombre: c.nombre, css: c.css }
  }
  return null
}

/** El color conocido que se llama así, si alguno. */
export function colorPorNombre(nombre: string): ColorDeProducto | null {
  const buscado = nombre.trim().toLowerCase()
  const c = COLORES.find((x) => x.nombre === buscado)
  return c ? { nombre: c.nombre, css: c.css } : null
}

/** Los tres canales de un "#rrggbb" o un "FFRRGGBB" de Excel. */
function canales(hex: string): [number, number, number] | null {
  const limpio = hex.replace('#', '').trim()
  const rgb = limpio.length === 8 ? limpio.slice(2) : limpio
  if (!/^[0-9a-f]{6}$/i.test(rgb)) return null
  return [
    parseInt(rgb.slice(0, 2), 16),
    parseInt(rgb.slice(2, 4), 16),
    parseInt(rgb.slice(4, 6), 16),
  ]
}

/**
 * Hasta qué distancia dos colores siguen siendo el mismo color.
 *
 * El dueño pinta la celda con la paleta de Excel, que no tiene exactamente
 * los mismos tonos que la pantalla: su amarillo es FFFF00 y el de acá es
 * EAB308. Tienen que caer en el mismo cajón.
 *
 * Y tiene que haber un límite: un tono que no se parece a ninguno es un
 * color que nadie definió, y adivinarle el más cercano sería ponerle uno al
 * azar. En ese caso no se marca nada y el informe lo dice.
 */
const DISTANCIA_MAXIMA = 140

/**
 * El color conocido más parecido a uno pintado a mano.
 *
 * Se compara en RGB con los canales pesados como los ve el ojo: el verde
 * pesa más que el azul. Es la aproximación barata de siempre y alcanza de
 * sobra para distinguir veinte colores que no se parecen entre sí.
 */
export function colorMasParecido(hex: string): ColorDeProducto | null {
  const pintado = canales(hex)
  if (!pintado) return null

  let mejor: { nombre: string; css: string; distancia: number } | null = null
  for (const c of COLORES) {
    const propio = canales(c.css)
    if (!propio) continue
    const dr = pintado[0] - propio[0]
    const dg = pintado[1] - propio[1]
    const db = pintado[2] - propio[2]
    const distancia = Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3
    if (!mejor || distancia < mejor.distancia) {
      mejor = { nombre: c.nombre, css: c.css, distancia }
    }
  }

  if (!mejor || mejor.distancia > DISTANCIA_MAXIMA) return null
  return { nombre: mejor.nombre, css: mejor.css }
}

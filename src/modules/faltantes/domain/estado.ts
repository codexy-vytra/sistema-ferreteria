/**
 * El recorrido de un faltante.
 *
 * Reemplaza la hoja "FALTANTES" de la planilla, donde la ferretería viene
 * anotando a mano lo que se acaba. En el papel el estado es implícito —se
 * tacha cuando llega—; acá es explícito, que es lo que permite ver de un
 * vistazo qué está pendiente de pedir y qué ya se pidió y no llegó.
 */

export const ESTADOS_FALTANTE = ['PENDIENTE', 'PEDIDO', 'RECIBIDO', 'CANCELADO'] as const

export type EstadoFaltante = (typeof ESTADOS_FALTANTE)[number]

const ETIQUETAS: Record<EstadoFaltante, string> = {
  PENDIENTE: 'Por pedir',
  PEDIDO: 'Pedido',
  RECIBIDO: 'Recibido',
  CANCELADO: 'Cancelado',
}

export function etiquetaDeEstado(estado: EstadoFaltante): string {
  return ETIQUETAS[estado]
}

/**
 * A qué estados se puede pasar desde cada uno.
 *
 * No es burocracia: el camino hacia atrás existe porque en el mostrador se
 * marca "pedido" por error todo el tiempo, y obligar a borrar y volver a
 * anotar perdería quién lo anotó y cuándo. Lo que no se puede es resucitar lo
 * cancelado: para eso se anota de nuevo, que además vuelve a sumar cantidad
 * si el artículo ya está en la lista.
 */
const TRANSICIONES: Record<EstadoFaltante, readonly EstadoFaltante[]> = {
  PENDIENTE: ['PEDIDO', 'RECIBIDO', 'CANCELADO'],
  PEDIDO: ['PENDIENTE', 'RECIBIDO', 'CANCELADO'],
  RECIBIDO: ['PEDIDO', 'PENDIENTE'],
  CANCELADO: [],
}

export function sePuedePasarA(desde: EstadoFaltante, hasta: EstadoFaltante): boolean {
  return TRANSICIONES[desde].includes(hasta)
}

export function estadosPosiblesDesde(estado: EstadoFaltante): readonly EstadoFaltante[] {
  return TRANSICIONES[estado]
}

/** Lo que todavía hay que comprar: es lo que se mira todos los días. */
export function estaAbierto(estado: EstadoFaltante): boolean {
  return estado === 'PENDIENTE' || estado === 'PEDIDO'
}

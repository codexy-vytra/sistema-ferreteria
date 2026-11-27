/**
 * Cuándo un precio dejó de ser confiable.
 *
 * En una ferretería los precios se mueven seguido, y la lista tiene 7.500
 * renglones: nadie va a repasarlos uno por uno para ver cuáles quedaron
 * viejos. La fecha ya está en la pantalla, pero leer "14 de julio" y hacer la
 * cuenta es trabajo que la lista puede hacer sola.
 *
 * Un mes es el límite que puso el dueño, y se nota por qué: con inflación,
 * cobrar un precio de hace cinco semanas es perder plata en cada venta.
 *
 * El rojo no es una alarma, es una marca: el precio se sigue pudiendo cantar,
 * pero conviene confirmarlo con la lista del proveedor antes.
 *
 * Y al revés: el verde dice que el precio es de esta quincena y se puede
 * cantar sin pensarlo. Entre los dos queda el gris, que es "ni una cosa ni
 * la otra" y es donde está la mayor parte de la lista.
 */

/** Desde cuántos días un precio se considera viejo. */
export const DIAS_PARA_VENCER = 30

/** Hasta cuántos días un precio se considera recién puesto. */
export const DIAS_PARA_SER_FRESCO = 15

const UN_DIA = 24 * 60 * 60 * 1000

/**
 * Si el precio está viejo.
 *
 * Sin fecha devuelve `false` y no `true`: no saber cuándo cambió no es lo
 * mismo que saber que es viejo, y pintar de rojo media lista por un dato que
 * falta hace que el rojo deje de significar algo.
 *
 * El `ahora` entra por parámetro para que la función sea pura y se pueda
 * testear el borde exacto sin esperar un mes.
 */
export function precioVencido(actualizadoEn: Date | string | null, ahora: Date): boolean {
  const dias = diasDesde(actualizadoEn, ahora)
  return dias !== null && dias >= DIAS_PARA_VENCER
}

/**
 * Si el precio es de esta quincena.
 *
 * Sin fecha devuelve `false`, por lo mismo que `precioVencido`: no saber
 * cuándo cambió no es saber que está fresco.
 */
export function precioFresco(actualizadoEn: Date | string | null, ahora: Date): boolean {
  const dias = diasDesde(actualizadoEn, ahora)
  return dias !== null && dias < DIAS_PARA_SER_FRESCO
}

/** Cuántos días pasaron, o `null` si no hay una fecha que valga. */
function diasDesde(actualizadoEn: Date | string | null, ahora: Date): number | null {
  if (!actualizadoEn) return null

  const fecha = new Date(actualizadoEn)
  if (Number.isNaN(fecha.getTime())) return null

  return (ahora.getTime() - fecha.getTime()) / UN_DIA
}

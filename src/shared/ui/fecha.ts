import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'
import { es } from 'date-fns/locale'

/**
 * Fechas en la hora de la ferretería.
 *
 * Ninguna fecha se formatea con las funciones nativas, y no es manía: en
 * producción las funciones de Vercel corren en **UTC** y no se puede cambiar
 * —`TZ` es una variable reservada que la plataforma rechaza—. El `.env` local
 * sí la define, así que una fecha puede verse bien en desarrollo y salir
 * corrida tres horas en producción.
 *
 * Con la zona explícita en cada llamada, el resultado es el mismo en las dos
 * partes. Importa sobre todo en los cortes por día —"lo de hoy", el cierre de
 * caja—, donde esas tres horas mueven lo de la noche al día siguiente.
 */

export const ZONA = 'America/Argentina/Buenos_Aires'

/** "5 oct". Para una lista donde la fecha acompaña y no es el dato principal. */
export function fechaCorta(fecha: Date | string): string {
  return formatInTimeZone(new Date(fecha), ZONA, "d 'de' MMM", { locale: es })
}

/**
 * "17:18". La hora sola, que es lo que distingue una venta de otra en el día.
 *
 * Por `date-fns-tz` y no por `toLocaleTimeString`, como todo lo demás acá. No
 * es manía: el nativo escribe la hora distinto en Node y en el navegador
 * —"05:18 p. m." con un espacio que no es el mismo byte— y React lo ve como
 * un texto que no coincide al hidratar. Además queda en 24 horas, que es como
 * se lee un registro.
 */
export function horaCorta(fecha: Date | string): string {
  return formatInTimeZone(new Date(fecha), ZONA, 'HH:mm')
}

/** "05/10/2026 21:47". Cuando hace falta el momento exacto. */
export function fechaYHora(fecha: Date | string): string {
  return formatInTimeZone(new Date(fecha), ZONA, 'dd/MM/yyyy HH:mm')
}

/**
 * El instante en que empieza ese día en la ferretería.
 *
 * "2026-10-08" no es un momento: es un día. Para preguntarle a la base por
 * las ventas de ese día hace falta el instante en que arranca, y arranca a
 * la medianoche de acá, no a la de UTC. Cortando en UTC se perderían las
 * ventas de las últimas tres horas, que son las de la tarde.
 */
export function comienzoDelDia(dia: string): Date {
  return fromZonedTime(`${dia} 00:00:00`, ZONA)
}

/** "2026-10-05". La clave con la que se agrupa por día. */
export function diaDe(fecha: Date | string): string {
  return formatInTimeZone(new Date(fecha), ZONA, 'yyyy-MM-dd')
}

/** "5 de octubre de 2026". El dato completo, para el título al pasar el mouse. */
export function fechaLarga(fecha: Date | string): string {
  return formatInTimeZone(new Date(fecha), ZONA, "d 'de' MMMM 'de' yyyy", { locale: es })
}

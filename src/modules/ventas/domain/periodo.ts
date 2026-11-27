/**
 * Desde cuándo mirar el registro de ventas.
 *
 * Lo que se pregunta en el mostrador es casi siempre "cuánto se hizo hoy".
 * Por eso el registro arranca mostrando hoy y no todo: con un año de ventas,
 * abrir la pantalla y ver el total histórico no contesta ninguna pregunta y
 * tarda en cargar.
 *
 * El corte se calcula sobre el día de la ferretería —no sobre una cantidad de
 * horas— porque "hoy" para quien atiende empieza cuando abre el negocio, no
 * veinticuatro horas atrás.
 */

export const PERIODOS = ['HOY', 'SEMANA', 'MES', 'TODO'] as const

export type Periodo = (typeof PERIODOS)[number]

export const PERIODO_POR_DEFECTO: Periodo = 'HOY'

const COMO_SE_LLAMA: Record<Periodo, string> = {
  HOY: 'Hoy',
  SEMANA: '7 días',
  MES: 'Este mes',
  TODO: 'Todo',
}

export function etiquetaDePeriodo(periodo: Periodo): string {
  return COMO_SE_LLAMA[periodo]
}

/** Lo que llega por la dirección puede ser cualquier cosa. */
export function leerPeriodo(texto: string | undefined | null): Periodo {
  const arriba = (texto ?? '').toUpperCase()
  return (PERIODOS as readonly string[]).includes(arriba)
    ? (arriba as Periodo)
    : PERIODO_POR_DEFECTO
}

/**
 * El primer día que entra en el período, como "2026-10-08".
 *
 * `null` es "todo": sin corte.
 *
 * Se trabaja con el día escrito y no con fechas porque el día ya viene
 * resuelto en la zona de la ferretería. Restarle horas a un `Date` acá
 * volvería a meter el problema de la zona, que en producción corre en UTC.
 *
 *  - HOY     hoy nomás.
 *  - SEMANA  los últimos siete días contando hoy, así que seis para atrás.
 *  - MES     desde el primero del mes. Es el mes del calendario y no treinta
 *            días para atrás: la pregunta que contesta es cuánto se facturó
 *            en el mes, y esa se corta el día primero.
 */
export function desdeQueDia(periodo: Periodo, hoy: string): string | null {
  switch (periodo) {
    case 'TODO':
      return null
    case 'HOY':
      return hoy
    case 'MES':
      return `${hoy.slice(0, 7)}-01`
    case 'SEMANA': {
      const [anio, mes, dia] = hoy.split('-').map(Number)
      if (!anio || !mes || !dia) return hoy
      // Se usa UTC a propósito: acá no se está midiendo un instante, se está
      // contando días de un almanaque, y el almanaque no tiene zona horaria.
      const siete = new Date(Date.UTC(anio, mes - 1, dia - 6))
      return siete.toISOString().slice(0, 10)
    }
  }
}

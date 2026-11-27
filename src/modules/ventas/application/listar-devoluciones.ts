import type { MotivoDevolucion } from '../domain/carrito'
import type { DevolucionRegistrada } from '../domain/devoluciones'

/**
 * De dónde sale la lista de Cambios y devoluciones.
 *
 * Los filtros van en la consulta y no en la pantalla, por la misma razón que
 * en el registro de ventas: traer un año de devoluciones al navegador para
 * mostrar las de esta semana es trabajo que no hace falta.
 */
export interface RepoDevoluciones {
  /** Las devoluciones, de la más nueva a la más vieja. */
  listar(filtro: FiltroDeDevoluciones): Promise<DevolucionRegistrada[]>
}

export interface FiltroDeDevoluciones {
  /** El primer día que entra, como "2026-10-08". `null` es desde siempre. */
  desde: string | null
  /** `null` es los dos motivos. */
  motivo: MotivoDevolucion | null
  /** Hasta cuántas traer: un tope de seguridad, no el filtro. */
  limite: number
}

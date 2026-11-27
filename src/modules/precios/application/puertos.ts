import type { ParametrosRegla } from '../domain/calculadora'

/**
 * Lo que el recálculo masivo necesita del mundo exterior, como interfaces.
 *
 * El caso de uso no sabe que existe Prisma: recibe estas funciones ya armadas.
 * Eso lo hace testeable sin base de datos y permite cambiar el almacenamiento
 * sin tocar la lógica.
 */

export interface ProductoParaRecalcular {
  id: string
  codigoInterno: string
  costo: string
  precioLista: string
  precioEfectivo: string
  /** Si es MANUAL, una persona fijó el precio y el recálculo no lo pisa. */
  precioEsManual: boolean
}

export interface PreciosNuevos {
  id: string
  precioLista: string
  precioEfectivo: string
}

export interface RepoPrecios {
  /** Trae un lote de productos a partir de un id, ordenado por id. */
  traerLote(desdeId: string | null, cantidad: number): Promise<ProductoParaRecalcular[]>
  /** Escribe los precios de un lote y registra el cambio en el historial. */
  guardarLote(precios: PreciosNuevos[], reglaId: string, reglaVersion: number): Promise<void>
  /** La regla activa de mayor prioridad. */
  reglaVigente(): Promise<{
    id: string
    version: number
    parametros: ParametrosRegla
  } | null>
}

export interface ResultadoRecalculo {
  revisados: number
  actualizados: number
  sinCambio: number
  omitidosPorSerManuales: number
}

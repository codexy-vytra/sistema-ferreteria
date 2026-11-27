import { Dinero } from '@/shared/dominio/dinero'
import { calcularEfectivo } from '../domain/calculadora'
import type { RepoPrecios, ResultadoRecalculo } from './puertos'

/**
 * Recalcula el precio de efectivo de todo el catálogo a partir del de lista.
 *
 * Va por lotes y no de una sola vez a propósito: con 7.500 productos, una sola
 * transacción contra una base serverless es un timeout asegurado. Cada lote se
 * guarda por su cuenta, así que si algo falla a la mitad lo ya aplicado queda
 * aplicado y el reporte dice hasta dónde se llegó.
 *
 * El recorrido es por `id` ascendente en vez de `skip/take` porque los lotes se
 * van escribiendo mientras se recorre: con paginación por posición, una fila
 * que cambia de lugar se procesa dos veces o no se procesa nunca.
 */
export async function recalcularPrecios(
  repo: RepoPrecios,
  opciones: {
    tamanioLote?: number
    alAvanzar?: (procesados: number) => void
  } = {},
): Promise<ResultadoRecalculo> {
  const tamanioLote = opciones.tamanioLote ?? 500

  const regla = await repo.reglaVigente()
  if (!regla) {
    throw new Error('No hay ninguna regla de precios activa. Corré `pnpm db:seed`.')
  }

  const resultado: ResultadoRecalculo = {
    revisados: 0,
    actualizados: 0,
    sinCambio: 0,
    omitidosPorSerManuales: 0,
  }

  let ultimoId: string | null = null

  for (;;) {
    const lote = await repo.traerLote(ultimoId, tamanioLote)
    if (lote.length === 0) break
    ultimoId = lote[lote.length - 1]!.id

    const aGuardar = []
    for (const producto of lote) {
      resultado.revisados++

      if (producto.precioEsManual) {
        resultado.omitidosPorSerManuales++
        continue
      }

      const lista = Dinero.desde(producto.precioLista)
      const { precioEfectivo } = calcularEfectivo(lista, regla.parametros)

      if (precioEfectivo.esIgualA(producto.precioEfectivo)) {
        resultado.sinCambio++
        continue
      }

      aGuardar.push({
        id: producto.id,
        precioLista: lista.aString(),
        precioEfectivo: precioEfectivo.aString(),
      })
    }

    if (aGuardar.length > 0) {
      await repo.guardarLote(aGuardar, regla.id, regla.version)
      resultado.actualizados += aGuardar.length
    }

    opciones.alAvanzar?.(resultado.revisados)
  }

  return resultado
}

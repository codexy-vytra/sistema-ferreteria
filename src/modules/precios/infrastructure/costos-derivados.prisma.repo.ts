import type { PrismaClient } from '@prisma-cliente'
import { Dinero } from '@/shared/dominio/dinero'
import type { RepoCostosDerivados } from '../application/costos-derivados'

/** Cuántos se escriben por tanda: ver `aumento.prisma.repo`. */
const LOTE = 100
const TIEMPOS = { maxWait: 15_000, timeout: 60_000 }

export function crearRepoCostosDerivados(prisma: PrismaClient): RepoCostosDerivados {
  return {
    async derivadosDe(origen) {
      const filas = await prisma.producto.findMany({
        where: {
          eliminadoEn: null,
          costoDivisor: { not: null },
          ...(origen === 'todos'
            ? { OR: [{ costoDesdeId: { not: null } }, { costoDesdePrecioId: { not: null } }] }
            : {
                OR: [
                  { costoDesdeId: { in: [...origen.productos] } },
                  { costoDesdePrecioId: { in: [...origen.cantidades] } },
                ],
              }),
        },
        select: {
          id: true,
          codigoInterno: true,
          costo: true,
          precioLista: true,
          precioEfectivo: true,
          costoDivisor: true,
          costoDesde: { select: { costo: true } },
          costoDesdePrecio: { select: { costo: true } },
        },
      })

      return filas.map((f) => {
        const delOrigen = f.costoDesde?.costo ?? f.costoDesdePrecio?.costo ?? null
        return {
          id: f.id,
          codigoInterno: f.codigoInterno,
          costo: Dinero.desde(f.costo.toString()),
          precioLista: Dinero.desde(f.precioLista.toString()),
          precioEfectivo: Dinero.desde(f.precioEfectivo.toString()),
          divisor: f.costoDivisor!.toString(),
          costoDelOrigen: delOrigen === null ? null : Dinero.desde(delOrigen.toString()),
        }
      })
    },

    async cajaDe(productoId) {
      const p = await prisma.producto.findUnique({
        where: { id: productoId },
        select: {
          costoDesdePrecio: {
            select: { id: true, costo: true, precioLista: true, precioEfectivo: true },
          },
        },
      })
      const caja = p?.costoDesdePrecio
      if (!caja) return null
      return {
        id: caja.id,
        costo: caja.costo === null ? null : Dinero.desde(caja.costo.toString()),
        precioLista: Dinero.desde(caja.precioLista.toString()),
        precioEfectivo: Dinero.desde(caja.precioEfectivo.toString()),
      }
    },

    async guardarCaja(caja) {
      await prisma.precioPorCantidad.update({
        where: { id: caja.id },
        data: {
          costo: caja.costo?.aStringCosto() ?? null,
          precioLista: caja.precioLista.aString(),
          precioEfectivo: caja.precioEfectivo.aString(),
        },
      })
    },

    async guardar(cambios, usuarioId) {
      const ahora = new Date()
      for (let i = 0; i < cambios.length; i += LOTE) {
        const lote = cambios.slice(i, i + LOTE)
        // El precio y su renglón en el historial, juntos: un costo derivado
        // que cambia sin dejar rastro sería imposible de explicar después.
        await prisma.$transaction(
          [
            ...lote.map((c) =>
              prisma.producto.update({
                where: { id: c.id },
                data: {
                  costo: c.costoNuevo,
                  precioLista: c.precioListaNuevo,
                  precioEfectivo: c.precioEfectivoNuevo,
                  costoActualizadoEn: ahora,
                  precioActualizadoEn: ahora,
                },
              }),
            ),
            prisma.historialPrecio.createMany({
              data: lote.map((c) => ({
                productoId: c.id,
                costoAnterior: c.costoAnterior,
                costoNuevo: c.costoNuevo,
                precioListaAnterior: c.precioListaAnterior,
                precioListaNuevo: c.precioListaNuevo,
                precioEfectivoAnterior: c.precioEfectivoAnterior,
                precioEfectivoNuevo: c.precioEfectivoNuevo,
                motivo: 'COSTO_DERIVADO',
                usuarioId,
              })),
            }),
          ],
          TIEMPOS,
        )
      }
    },
  }
}

import type { PrismaClient } from '@prisma-cliente'
import { Dinero } from '@/shared/dominio/dinero'
import type { RepoAumento } from '../application/aumentar-por-proveedor'

/**
 * Cuántos artículos se escriben por tanda.
 *
 * Ni uno por uno --mil viajes a la base-- ni todos de una: con Neon
 * serverless, una transacción de mil filas es un tiempo de espera agotado
 * seguro.
 */
const LOTE = 100

/**
 * Cuánto se le da a cada tanda.
 *
 * Los cinco segundos que Prisma da por defecto no alcanzan, y se nota recién
 * al aplicar: con la base local lenta, TRES artículos tardaron 5,4 segundos
 * y la transacción expiró con el aumento a medio escribir. En Neon es peor,
 * porque la primera consulta después de dormirse tarda uno a tres segundos
 * y eso se come el presupuesto antes de empezar.
 *
 * Es el mismo problema que tuvieron las ventas y se resuelve igual: dando
 * tiempo de verdad en vez de confiar en un valor pensado para consultas que
 * no esperan a nadie.
 */
const TIEMPOS = { maxWait: 15_000, timeout: 60_000 }

export function crearRepoAumento(prisma: PrismaClient): RepoAumento {
  return {
    async nombreDelProveedor(proveedorId) {
      const p = await prisma.proveedor.findUnique({
        where: { id: proveedorId },
        select: { nombre: true },
      })
      return p?.nombre ?? null
    },

    async delProveedor(proveedorId) {
      const productos = await prisma.producto.findMany({
        where: {
          eliminadoEn: null,
          proveedores: { some: { proveedorId } },
        },
        orderBy: { orden: 'asc' },
        select: {
          id: true,
          codigoInterno: true,
          nombre: true,
          costo: true,
          precioLista: true,
          precioEfectivo: true,
          margenPct: true,
          costoDivisor: true,
          costoDesdeId: true,
          costoDesdePrecioId: true,
          otrosPrecios: {
            select: { id: true, costo: true, precioLista: true, precioEfectivo: true },
          },
        },
      })

      return productos.map((p) => ({
        id: p.id,
        codigoInterno: p.codigoInterno,
        nombre: p.nombre,
        costo: Dinero.desde(p.costo.toString()),
        precioLista: Dinero.desde(p.precioLista.toString()),
        precioEfectivo: Dinero.desde(p.precioEfectivo.toString()),
        margenPct: p.margenPct === null ? null : p.margenPct.toString(),
        saleDeOtro:
          p.costoDivisor !== null && (p.costoDesdeId !== null || p.costoDesdePrecioId !== null),
        otrosPrecios: p.otrosPrecios.map((o) => ({
          id: o.id,
          costo: o.costo === null ? null : Dinero.desde(o.costo.toString()),
          precioLista: Dinero.desde(o.precioLista.toString()),
          precioEfectivo: Dinero.desde(o.precioEfectivo.toString()),
        })),
      }))
    },

    async guardar(cambios, usuarioId) {
      const ahora = new Date()

      for (let i = 0; i < cambios.length; i += LOTE) {
        const lote = cambios.slice(i, i + LOTE)

        // Los precios y el historial, en la misma transacción: un aumento a
        // medio escribir --precios nuevos sin su renglón en el historial--
        // es peor que uno que no se aplicó.
        await prisma.$transaction(
          [
            ...lote
              .filter((c) => !c.soloOtrosPrecios)
              .map((c) =>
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
            // La caja y el kilo suben con el artículo, en la misma tanda:
            // un aumento que deja la caja con el precio viejo la vende más
            // barata por unidad que el de a diez.
            ...lote.flatMap((c) =>
              c.otrosPrecios.map((o) =>
                prisma.precioPorCantidad.update({
                  where: { id: o.id },
                  data: {
                    costo: o.costoNuevo,
                    precioLista: o.precioListaNuevo,
                    precioEfectivo: o.precioEfectivoNuevo,
                  },
                }),
              ),
            ),
            prisma.historialPrecio.createMany({
              data: lote
                .filter((c) => !c.soloOtrosPrecios)
                .map((c) => ({
                  productoId: c.id,
                  costoAnterior: c.costoAnterior,
                  costoNuevo: c.costoNuevo,
                  precioListaAnterior: c.precioListaAnterior,
                  precioListaNuevo: c.precioListaNuevo,
                  precioEfectivoAnterior: c.precioEfectivoAnterior,
                  precioEfectivoNuevo: c.precioEfectivoNuevo,
                  motivo: 'AUMENTO_DE_PROVEEDOR',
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

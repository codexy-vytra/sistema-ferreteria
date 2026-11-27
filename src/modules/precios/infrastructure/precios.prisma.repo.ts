import { Prisma, type PrismaClient } from '@prisma-cliente'
import type { ParametrosRegla } from '../domain/calculadora'
import type { PreciosNuevos, RepoPrecios } from '../application/puertos'

/**
 * Implementación del repositorio de precios contra Prisma.
 *
 * Es el único archivo de este módulo que sabe que existe una base de datos.
 */
export function crearRepoPrecios(prisma: PrismaClient): RepoPrecios {
  return {
    async reglaVigente() {
      const regla = await prisma.reglaPrecio.findFirst({
        where: { activa: true },
        orderBy: [{ prioridad: 'desc' }, { version: 'desc' }],
      })
      if (!regla) return null

      const parametros: ParametrosRegla = {
        markupPct: regla.markupPct.toString(),
        ivaPct: regla.ivaPct.toString(),
        descuentoEfectivoPct: regla.descuentoEfectivoPct.toString(),
        recargoFijo: regla.recargoFijo.toString(),
        modoRedondeo: regla.modoRedondeo,
        pasoRedondeoLista: regla.pasoRedondeoLista.toString(),
        pasoRedondeoEfectivo: regla.pasoRedondeoEfectivo.toString(),
      }
      return { id: regla.id, version: regla.version, parametros }
    },

    async traerLote(desdeId, cantidad) {
      const productos = await prisma.producto.findMany({
        where: {
          eliminadoEn: null,
          ...(desdeId ? { id: { gt: desdeId } } : {}),
        },
        orderBy: { id: 'asc' },
        take: cantidad,
        select: {
          id: true,
          codigoInterno: true,
          costo: true,
          precioLista: true,
          precioEfectivo: true,
          origenPrecio: true,
        },
      })

      // Los Decimal salen como string: convertirlos a number perdería precisión
      // en silencio, que es exactamente lo que el dominio evita.
      return productos.map((p) => ({
        id: p.id,
        codigoInterno: p.codigoInterno,
        costo: p.costo.toString(),
        precioLista: p.precioLista.toString(),
        precioEfectivo: p.precioEfectivo.toString(),
        precioEsManual: p.origenPrecio === 'MANUAL',
      }))
    },

    async guardarLote(precios: PreciosNuevos[], reglaId, reglaVersion) {
      if (precios.length === 0) return
      const ahora = new Date()

      // Los valores anteriores se leen antes de escribir, para dejarlos en el
      // historial: es lo que permite explicar un precio y revertir un cambio.
      const anteriores = new Map(
        (
          await prisma.producto.findMany({
            where: { id: { in: precios.map((p) => p.id) } },
            select: { id: true, precioLista: true, precioEfectivo: true },
          })
        ).map((p) => [p.id, p]),
      )

      // Una sola sentencia para todo el lote, en vez de un UPDATE por producto.
      //
      // No es microoptimización: 500 updates sueltos tardan más de los 5
      // segundos que Prisma le da por defecto a una transacción, y el recálculo
      // fallaba por timeout. Con un UPDATE ... FROM (VALUES ...) el lote entero
      // es un viaje a la base en vez de 500.
      const filas = Prisma.join(
        precios.map(
          (p) => Prisma.sql`(${p.id}, ${p.precioLista}::decimal, ${p.precioEfectivo}::decimal)`,
        ),
      )

      await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`
            UPDATE "Producto" p
               SET "precioLista"         = v.lista,
                   "precioEfectivo"      = v.efectivo,
                   "reglaPrecioId"       = ${reglaId},
                   "reglaPrecioVersion"  = ${reglaVersion},
                   "preciosCalculadosEn" = ${ahora},
                   "precioActualizadoEn"  = ${ahora}
              FROM (VALUES ${filas}) AS v(id, lista, efectivo)
             WHERE p.id = v.id
          `
          await tx.historialPrecio.createMany({
            data: precios.map((p) => ({
              productoId: p.id,
              precioListaAnterior: anteriores.get(p.id)?.precioLista ?? null,
              precioListaNuevo: p.precioLista,
              precioEfectivoAnterior: anteriores.get(p.id)?.precioEfectivo ?? null,
              precioEfectivoNuevo: p.precioEfectivo,
              motivo: 'RECALCULO_MASIVO',
            })),
          })
        },
        { timeout: 30_000 },
      )
    },
  }
}

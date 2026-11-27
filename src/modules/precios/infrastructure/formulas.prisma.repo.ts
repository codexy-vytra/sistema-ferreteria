import type { PrismaClient } from '@prisma-cliente'
import type { RepoFormulas } from '../application/formulas-de-proveedores'

/**
 * Las fórmulas de los proveedores, contra Postgres.
 *
 * El conteo de artículos y el de los que están en dólares vienen en la misma
 * consulta que los proveedores: son unos novecientos registros y pedirlos de
 * a uno serían novecientos viajes.
 */
export function crearRepoFormulas(prisma: PrismaClient): RepoFormulas {
  return {
    async todas() {
      const proveedores = await prisma.proveedor.findMany({
        // Solo los de verdad. La columna A de la planilla dejó cientos de
        // códigos y anotaciones cargados como proveedores --"RIO 6001",
        // "WBSAT01", "LISTA 299"--, y apagarlos es lo que hace que esta
        // pantalla se pueda leer. Siguen atados a sus artículos.
        where: { activo: true },
        select: {
          id: true,
          nombre: true,
          descuentoPct: true,
          ivaPct: true,
          cotizacion: true,
          _count: { select: { productos: true } },
        },
        orderBy: { nombre: 'asc' },
      })

      // Cuántos artículos de cada proveedor se facturan en dólares. Se pide
      // agrupado y no por proveedor para que sea una sola consulta.
      const enDolares = await prisma.productoProveedor.groupBy({
        by: ['proveedorId'],
        where: {
          esPrincipal: true,
          producto: { eliminadoEn: null, moneda: 'USD' },
        },
        _count: { _all: true },
      })
      const dolaresDe = new Map(enDolares.map((d) => [d.proveedorId, d._count._all]))

      return proveedores.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        articulos: p._count.productos,
        // Decimal cruza el borde como string: pasarlo a number perdería
        // precisión en silencio, que es la regla de la casa.
        descuentoPct: p.descuentoPct === null ? null : p.descuentoPct.toString(),
        ivaPct: p.ivaPct === null ? null : p.ivaPct.toString(),
        cotizacion: p.cotizacion === null ? null : p.cotizacion.toString(),
        enDolares: dolaresDe.get(p.id) ?? 0,
      }))
    },

    async guardar(proveedorId, formula) {
      await prisma.proveedor.update({
        where: { id: proveedorId },
        data: { descuentoPct: formula.descuentoPct, ivaPct: formula.ivaPct },
      })
    },
  }
}

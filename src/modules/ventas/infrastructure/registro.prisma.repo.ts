import type { PrismaClient } from '@prisma-cliente'
import { comienzoDelDia, diaDe } from '@/shared/ui/fecha'
import type { RepoRegistroDeVentas } from '../application/listar-ventas'

export function crearRepoRegistro(prisma: PrismaClient): RepoRegistroDeVentas {
  return {
    async listar({ medios, desde, limite }) {
      const ventas = await prisma.venta.findMany({
        where: {
          ...(medios.length > 0 ? { pagos: { some: { medio: { in: [...medios] } } } } : {}),
          // El día empieza a medianoche en la zona de la ferretería, no en
          // UTC: en producción las funciones corren en UTC y cortar ahí
          // dejaría afuera las ventas de las últimas tres horas del día.
          ...(desde ? { fecha: { gte: comienzoDelDia(desde) } } : {}),
        },
        orderBy: { fecha: 'desc' },
        take: limite,
        select: {
          id: true,
          numero: true,
          fecha: true,
          total: true,
          anuladaEn: true,
          usuario: { select: { usuario: true } },
          pagos: { select: { medio: true }, take: 1 },
          _count: { select: { items: true } },
        },
      })

      return ventas.map((v) => ({
        id: v.id,
        numero: v.numero,
        // El día se calcula acá, en la zona de la ferretería. En producción
        // las funciones corren en UTC: agrupando con la fecha cruda, las
        // ventas de la noche caerían en el día siguiente.
        dia: diaDe(v.fecha),
        fecha: v.fecha.toISOString(),
        medio: v.pagos[0]?.medio ?? 'EFECTIVO',
        total: v.total.toString(),
        anulada: v.anuladaEn !== null,
        vendedor: v.usuario.usuario,
        renglones: v._count.items,
      }))
    },

    async renglones(ventaId) {
      const items = await prisma.itemVenta.findMany({
        where: { ventaId },
        orderBy: { orden: 'asc' },
        select: {
          codigoInterno: true,
          nombre: true,
          cantidad: true,
          precioUnitario: true,
          subtotal: true,
          motivoDevolucion: true,
          detalleDevolucion: true,
        },
      })
      return items.map((i) => ({
        codigoInterno: i.codigoInterno,
        nombre: i.nombre,
        cantidad: i.cantidad.toString(),
        precioUnitario: i.precioUnitario.toString(),
        subtotal: i.subtotal.toString(),
        motivoDevolucion: i.motivoDevolucion,
        detalleDevolucion: i.detalleDevolucion,
      }))
    },

    async cambiarMedio(ventaId, medio) {
      // Una sola sentencia acotada por la venta: si no existe, no toca nada y
      // lo dice, en vez de decir que anduvo.
      const { count } = await prisma.pagoVenta.updateMany({ where: { ventaId }, data: { medio } })
      return count > 0
    },
  }
}

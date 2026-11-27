import type { PrismaClient } from '@prisma-cliente'
import { Dinero } from '@/shared/dominio/dinero'
import { comienzoDelDia, diaDe } from '@/shared/ui/fecha'
import type { RepoDevoluciones } from '../application/listar-devoluciones'

export function crearRepoDevoluciones(prisma: PrismaClient): RepoDevoluciones {
  return {
    async listar({ desde, motivo, limite }) {
      const renglones = await prisma.itemVenta.findMany({
        where: {
          motivoDevolucion: motivo ?? { not: null },
          // El día empieza a medianoche en la zona de la ferretería, no en
          // UTC: ver el registro de ventas.
          ...(desde ? { venta: { fecha: { gte: comienzoDelDia(desde) } } } : {}),
        },
        orderBy: [{ venta: { fecha: 'desc' } }, { orden: 'asc' }],
        take: limite,
        select: {
          id: true,
          codigoInterno: true,
          nombre: true,
          cantidad: true,
          subtotal: true,
          motivoDevolucion: true,
          detalleDevolucion: true,
          venta: {
            select: {
              numero: true,
              fecha: true,
              anuladaEn: true,
              usuario: { select: { usuario: true } },
            },
          },
          // El proveedor de HOY, no el del día de la venta: lo que importa es
          // a quién reclamarle ahora.
          producto: {
            select: {
              proveedores: {
                where: { esPrincipal: true },
                select: { proveedor: { select: { nombre: true } } },
                take: 1,
              },
            },
          },
        },
      })

      return renglones.map((r) => ({
        id: r.id,
        ventaNumero: r.venta.numero,
        fecha: r.venta.fecha.toISOString(),
        dia: diaDe(r.venta.fecha),
        codigoInterno: r.codigoInterno,
        nombre: r.nombre,
        // Se guardan en negativo, que es lo que son en la venta. Acá se
        // muestran como lo que se devolvió: una lámpara, $ 892,86.
        cantidad: r.cantidad.abs().toString(),
        importe: Dinero.desde(r.subtotal.toString()).valorAbsoluto().aString(),
        // El `where` trae solo los que tienen motivo.
        motivo: r.motivoDevolucion!,
        detalle: r.detalleDevolucion,
        vendedor: r.venta.usuario.usuario,
        proveedor: r.producto?.proveedores[0]?.proveedor.nombre ?? null,
        anulada: r.venta.anuladaEn !== null,
      }))
    },
  }
}

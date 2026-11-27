import type { PrismaClient } from '@prisma-cliente'
import { Dinero } from '@/shared/dominio/dinero'
import type { RepoEdicion } from '../application/editar-producto'

export function crearRepoEdicion(prisma: PrismaClient): RepoEdicion {
  return {
    async actual(codigoInterno) {
      const p = await prisma.producto.findUnique({
        where: { codigoInterno },
        select: {
          id: true,
          nombre: true,
          costo: true,
          precioLista: true,
          precioEfectivo: true,
          stock: true,
          stockMinimo: true,
          costoDivisor: true,
          costoDesde: { select: { codigoInterno: true, nombre: true } },
          costoDesdePrecio: { select: { cantidad: true, presentacion: true } },
          proveedores: {
            where: { esPrincipal: true },
            select: { proveedor: { select: { nombre: true } } },
            take: 1,
          },
        },
      })
      if (!p) return null
      return {
        id: p.id,
        nombre: p.nombre,
        grupo: p.proveedores[0]?.proveedor.nombre ?? null,
        costo: p.costo.toString(),
        precioLista: p.precioLista.toString(),
        precioEfectivo: p.precioEfectivo.toString(),
        stock: p.stock.toString(),
        stockMinimo: p.stockMinimo.toString(),
        costoSaleDe: deDondeSaleElCosto(p),
      }
    },

    async guardar(id, datos, anterior, usuarioId) {
      // Los importes se comparan por VALOR y no como texto.
      //
      // Prisma devuelve el costo como "46098.72" y el dominio lo escribe con
      // cuatro decimales, "46098.7200": son el mismo número y como string
      // distintos. Comparando texto, cambiarle la marca a un producto
      // registraba un cambio de precio que nunca ocurrió y ensuciaba el
      // historial.
      const cambio = (antes: string, despues: string) =>
        !Dinero.desde(antes).esIgualA(Dinero.desde(despues))

      const huboCambioDePrecio =
        cambio(anterior.costo, datos.costo) ||
        cambio(anterior.precioLista, datos.precioLista) ||
        cambio(anterior.precioEfectivo, datos.precioEfectivo)

      // La fecha que queda en el producto, para poder devolverla sin volver
      // a leerlo: la pantalla la necesita para pintar la columna de la fecha
      // sin recargar la lista entera.
      let precioActualizadoEn: Date | null = null

      await prisma.$transaction(async (tx) => {
        const guardado = await tx.producto.update({
          where: { id },
          data: {
            ...datos,
            // Quien edita a mano manda sobre el motor: el recálculo masivo ya
            // no le pisa el precio a este producto.
            origenPrecio: 'MANUAL',
            costoActualizadoEn: cambio(anterior.costo, datos.costo) ? new Date() : undefined,
            // La fecha del precio solo se mueve si el precio se movió: un
            // retoque al nombre no puede hacer parecer que el precio es de hoy.
            precioActualizadoEn: huboCambioDePrecio ? new Date() : undefined,
          },
          select: { precioActualizadoEn: true },
        })
        precioActualizadoEn = guardado.precioActualizadoEn

        // Solo se anota en el historial si de verdad cambió plata: un retoque
        // al nombre no tiene por qué ensuciar el registro de precios.
        // El stock no se cambia a la callada: cada ajuste deja su renglón en
        // el libro mayor, con el saldo que quedó. Es la tabla que permite
        // auditar una diferencia sin volver a sumar todas las ventas.
        const cantidad = Number(datos.stock) - Number(anterior.stock)
        if (cantidad !== 0) {
          await tx.movimientoStock.create({
            data: {
              productoId: id,
              tipo: 'AJUSTE',
              cantidad: cantidad.toFixed(3),
              saldoResultante: datos.stock,
              motivo: 'Ajuste a mano desde la lista',
              usuarioId,
            },
          })
        }

        if (huboCambioDePrecio) {
          await tx.historialPrecio.create({
            data: {
              productoId: id,
              costoAnterior: anterior.costo,
              costoNuevo: datos.costo,
              precioListaAnterior: anterior.precioLista,
              precioListaNuevo: datos.precioLista,
              precioEfectivoAnterior: anterior.precioEfectivo,
              precioEfectivoNuevo: datos.precioEfectivo,
              motivo: 'EDICION_MANUAL',
              usuarioId,
            },
          })
        }
      })

      return {
        precioActualizadoEn:
          precioActualizadoEn === null ? null : (precioActualizadoEn as Date).toISOString(),
      }
    },
  }
}

/** De dónde sale el costo, en palabras: "551 TACO DE NYLON SX ÷ 500", "su caja ×200 ÷ 20". */
function deDondeSaleElCosto(p: {
  costoDivisor: { toString(): string } | null
  costoDesde: { codigoInterno: string; nombre: string } | null
  costoDesdePrecio: { cantidad: { toString(): string }; presentacion: string | null } | null
}): string | null {
  if (p.costoDivisor === null) return null
  const divisor = `÷ ${p.costoDivisor.toString().replace('.', ',')}`
  if (p.costoDesde) return `${p.costoDesde.codigoInterno} ${p.costoDesde.nombre} ${divisor}`
  if (p.costoDesdePrecio) {
    const que = p.costoDesdePrecio.presentacion ?? 'bulto'
    return `su ${que} ×${p.costoDesdePrecio.cantidad.toString()} ${divisor}`
  }
  return null
}

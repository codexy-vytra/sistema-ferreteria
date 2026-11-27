import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * Tests de cimientos (Fase 0).
 *
 * No prueban lógica de negocio: prueban que la infraestructura sobre la que se
 * va a construir todo lo demás realmente se comporta como asumimos. Cada uno de
 * estos puntos, si estuviera mal, se descubriría tarde y en producción:
 *
 *  1. Las transacciones interactivas funcionan con el driver adapter.
 *     Si no funcionaran, no habría forma de registrar una venta y descontar
 *     stock de manera atómica.
 *
 *  2. El descuento condicional de stock es atómico con escritores concurrentes.
 *     Es el escenario de las 3 cajas del mostrador vendiendo el mismo artículo.
 *
 *  3. El trigger de `rev` versiona TODA escritura sobre Producto.
 *     Es la base de los deltas que mantienen sincronizadas las 3 PCs.
 *
 *  4. El UNIQUE de `clientRequestId` hace imposible duplicar una venta.
 *
 *  5. Los Decimal van y vuelven de la base sin perder precisión.
 */

async function crearUsuario(sufijo = '') {
  return db.usuario.create({
    data: {
      usuario: `tester${sufijo}`,
      nombre: 'Tester',
      passwordHash: 'x',
      rol: 'ADMIN',
    },
  })
}

async function crearProducto(codigo: string, stock: string, precio = '100.00') {
  return db.producto.create({
    data: {
      codigoInterno: codigo,
      nombre: `Producto ${codigo}`,
      textoBusqueda: `producto ${codigo}`.toLowerCase(),
      stock,
      precioLista: precio,
      precioEfectivo: precio,
    },
  })
}

/**
 * Descuento condicional atómico. Es la forma en que el sistema va a descontar
 * stock en cada venta.
 *
 * La clave es que la condición y la escritura viajan en UNA sola sentencia.
 * Un `SELECT` seguido de un `UPDATE` dejaría una ventana entre ambos por la que
 * se cuela otra caja, y las dos venderían la última unidad.
 */
async function descontarStock(tx: typeof db, productoId: string, cantidad: string) {
  const filas = await tx.$executeRaw`
    UPDATE "Producto"
       SET stock = stock - ${cantidad}::decimal
     WHERE id = ${productoId}
       AND stock >= ${cantidad}::decimal
  `
  if (filas === 0) throw new Error('STOCK_INSUFICIENTE')
  return filas
}

beforeAll(async () => {
  // Abre la conexion una sola vez: en frio tarda varios segundos y no tiene
  // sentido pagar eso dentro del primer hook de limpieza.
  await db.$connect()
})

beforeEach(async () => {
  await limpiarBase()
})

afterAll(async () => {
  await cerrarBase()
})

describe('cimientos de infraestructura', () => {
  describe('transacciones interactivas', () => {
    it('el driver adapter soporta transacciones interactivas', async () => {
      const usuario = await crearUsuario()
      const producto = await crearProducto('TX-1', '10')

      const venta = await db.$transaction(
        async (tx) => {
          await descontarStock(tx as typeof db, producto.id, '3')
          return tx.venta.create({
            data: {
              clientRequestId: crypto.randomUUID(),
              usuarioId: usuario.id,
              subtotal: '300.00',
              total: '300.00',
              items: {
                create: {
                  productoId: producto.id,
                  codigoInterno: producto.codigoInterno,
                  nombre: producto.nombre,
                  cantidad: '3',
                  precioUnitario: '100.00',
                  precioListaSnap: '100.00',
                  costoUnitario: '0',
                  subtotal: '300.00',
                },
              },
            },
            include: { items: true },
          })
        },
        { isolationLevel: 'ReadCommitted', timeout: 10_000 },
      )

      expect(venta.items).toHaveLength(1)
      const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
      expect(despues.stock.toString()).toBe('7')
    })

    it('un error adentro de la transacción revierte TODO, incluido el stock', async () => {
      const usuario = await crearUsuario()
      const producto = await crearProducto('TX-2', '10')

      await expect(
        db.$transaction(async (tx) => {
          await descontarStock(tx as typeof db, producto.id, '4')
          await tx.venta.create({
            data: {
              clientRequestId: crypto.randomUUID(),
              usuarioId: usuario.id,
              subtotal: '400.00',
              total: '400.00',
            },
          })
          throw new Error('fallo simulado después de descontar stock')
        }),
      ).rejects.toThrow('fallo simulado')

      const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
      expect(despues.stock.toString()).toBe('10')
      expect(await db.venta.count()).toBe(0)
    })
  })

  describe('stock con 3 cajas concurrentes', () => {
    it('con stock 2 y tres ventas simultáneas de 1, pasan exactamente dos', async () => {
      const usuario = await crearUsuario()
      const producto = await crearProducto('CONC-1', '2')

      const resultados = await Promise.allSettled(
        [1, 2, 3].map(() =>
          db.$transaction(async (tx) => {
            await descontarStock(tx as typeof db, producto.id, '1')
            return tx.venta.create({
              data: {
                clientRequestId: crypto.randomUUID(),
                usuarioId: usuario.id,
                subtotal: '100.00',
                total: '100.00',
              },
            })
          }),
        ),
      )

      const exitos = resultados.filter((r) => r.status === 'fulfilled')
      const fallos = resultados.filter((r) => r.status === 'rejected')

      expect(exitos).toHaveLength(2)
      expect(fallos).toHaveLength(1)
      expect((fallos[0] as PromiseRejectedResult).reason).toMatchObject({
        message: expect.stringContaining('STOCK_INSUFICIENTE'),
      })

      const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
      expect(despues.stock.toString()).toBe('0')
      expect(await db.venta.count()).toBe(2)
    })

    it('nunca deja el stock en negativo, aunque se pidan más unidades de las que hay', async () => {
      const producto = await crearProducto('CONC-2', '5')

      await expect(
        db.$transaction((tx) => descontarStock(tx as typeof db, producto.id, '6')),
      ).rejects.toThrow('STOCK_INSUFICIENTE')

      const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
      expect(despues.stock.toString()).toBe('5')
    })

    it('el CHECK de la base frena un UPDATE a mano mal escrito', async () => {
      // Última red: si alguien se saltea el camino seguro, la base no lo deja.
      const producto = await crearProducto('CONC-3', '1')

      await expect(
        db.$executeRaw`UPDATE "Producto" SET stock = -1 WHERE id = ${producto.id}`,
      ).rejects.toThrow(/chk_producto_stock_no_negativo/i)
    })

    it('soporta cantidades fraccionadas (metros de cable)', async () => {
      const producto = await crearProducto('CONC-4', '10.500')

      await db.$transaction((tx) => descontarStock(tx as typeof db, producto.id, '2.750'))

      const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
      expect(despues.stock.toString()).toBe('7.75')
    })
  })

  describe('trigger de rev', () => {
    it('asigna un rev al insertar', async () => {
      const p = await crearProducto('REV-1', '1')
      expect(p.rev).toBeGreaterThan(0n)
    })

    it('sube el rev en cada actualización', async () => {
      const p = await crearProducto('REV-2', '1')
      const actualizado = await db.producto.update({
        where: { id: p.id },
        data: { precioLista: '150.00' },
      })
      expect(actualizado.rev).toBeGreaterThan(p.rev)
    })

    it('sube el rev también en un UPDATE crudo que esquiva la aplicación', async () => {
      // Este es el punto del trigger: ninguna escritura puede olvidarse de versionar,
      // venga de un script de importación o de Prisma Studio.
      const p = await crearProducto('REV-3', '1')
      await db.$executeRaw`UPDATE "Producto" SET "precioLista" = 999 WHERE id = ${p.id}`

      const despues = await db.producto.findUniqueOrThrow({ where: { id: p.id } })
      expect(despues.rev).toBeGreaterThan(p.rev)
    })

    it('el rev es monótono y global entre productos', async () => {
      const a = await crearProducto('REV-4', '1')
      const b = await crearProducto('REV-5', '1')
      const c = await crearProducto('REV-6', '1')
      expect(a.rev < b.rev).toBe(true)
      expect(b.rev < c.rev).toBe(true)
    })

    it('permite traer solo los productos cambiados desde un rev dado', async () => {
      // Es exactamente la consulta de /api/catalogo/delta.
      await crearProducto('DELTA-1', '1')
      const corte = await crearProducto('DELTA-2', '1')
      await crearProducto('DELTA-3', '1')

      const cambiados = await db.producto.findMany({
        where: { rev: { gt: corte.rev } },
        orderBy: { rev: 'asc' },
      })

      expect(cambiados.map((p) => p.codigoInterno)).toEqual(['DELTA-3'])
    })
  })

  describe('idempotencia de ventas', () => {
    it('el UNIQUE de clientRequestId impide duplicar una venta', async () => {
      const usuario = await crearUsuario()
      const idDeCliente = crypto.randomUUID()

      const datos = {
        clientRequestId: idDeCliente,
        usuarioId: usuario.id,
        subtotal: '500.00',
        total: '500.00',
      }

      await db.venta.create({ data: datos })
      await expect(db.venta.create({ data: datos })).rejects.toMatchObject({ code: 'P2002' })

      expect(await db.venta.count()).toBe(1)
    })

    it('cinco envíos simultáneos del mismo carrito generan UNA sola venta', async () => {
      // El escenario real: el vendedor aprieta Enter cinco veces, o la cola
      // offline reintenta mientras la primera request todavía estaba en vuelo.
      const usuario = await crearUsuario()
      const idDeCliente = crypto.randomUUID()

      const resultados = await Promise.allSettled(
        Array.from({ length: 5 }, () =>
          db.venta.create({
            data: {
              clientRequestId: idDeCliente,
              usuarioId: usuario.id,
              subtotal: '500.00',
              total: '500.00',
            },
          }),
        ),
      )

      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      expect(await db.venta.count()).toBe(1)
    })

    it('los números de venta son correlativos', async () => {
      const usuario = await crearUsuario()
      const ventas = []
      for (let i = 0; i < 3; i++) {
        ventas.push(
          await db.venta.create({
            data: {
              clientRequestId: crypto.randomUUID(),
              usuarioId: usuario.id,
              subtotal: '10.00',
              total: '10.00',
            },
          }),
        )
      }
      const numeros = ventas.map((v) => v.numero)
      expect(numeros[1]).toBe(numeros[0]! + 1)
      expect(numeros[2]).toBe(numeros[1]! + 1)
    })
  })

  describe('precisión de Decimal contra la base', () => {
    it('un costo de 4 decimales vuelve exacto', async () => {
      const p = await db.producto.create({
        data: {
          codigoInterno: 'DEC-1',
          nombre: 'Tornillo suelto',
          textoBusqueda: 'tornillo suelto',
          costo: '0.0375',
        },
      })
      const leido = await db.producto.findUniqueOrThrow({ where: { id: p.id } })
      expect(leido.costo.toString()).toBe('0.0375')
    })

    it('un precio grande no pierde centavos', async () => {
      const p = await db.producto.create({
        data: {
          codigoInterno: 'DEC-2',
          nombre: 'Caro',
          textoBusqueda: 'caro',
          precioLista: '99999999.99',
        },
      })
      const leido = await db.producto.findUniqueOrThrow({ where: { id: p.id } })
      expect(leido.precioLista.toString()).toBe('99999999.99')
    })

    it('el snapshot del ítem de venta no cambia cuando cambia el precio del producto', async () => {
      const usuario = await crearUsuario()
      const producto = await crearProducto('SNAP-1', '10', '1500.00')

      await db.venta.create({
        data: {
          clientRequestId: crypto.randomUUID(),
          usuarioId: usuario.id,
          subtotal: '1500.00',
          total: '1500.00',
          items: {
            create: {
              productoId: producto.id,
              codigoInterno: producto.codigoInterno,
              nombre: producto.nombre,
              cantidad: '1',
              precioUnitario: '1500.00',
              precioListaSnap: '1500.00',
              costoUnitario: '0',
              subtotal: '1500.00',
            },
          },
        },
      })

      // Llega una lista nueva del proveedor y el precio sube un 60%.
      await db.producto.update({
        where: { id: producto.id },
        data: { nombre: 'Nombre cambiado', precioLista: '2400.00' },
      })

      const item = await db.itemVenta.findFirstOrThrow()
      expect(item.precioUnitario.toString()).toBe('1500')
      expect(item.nombre).toBe('Producto SNAP-1')
    })

    it('borrar un producto no borra la venta histórica', async () => {
      const usuario = await crearUsuario()
      const producto = await crearProducto('SNAP-2', '10')

      await db.venta.create({
        data: {
          clientRequestId: crypto.randomUUID(),
          usuarioId: usuario.id,
          subtotal: '100.00',
          total: '100.00',
          items: {
            create: {
              productoId: producto.id,
              codigoInterno: producto.codigoInterno,
              nombre: producto.nombre,
              cantidad: '1',
              precioUnitario: '100.00',
              precioListaSnap: '100.00',
              costoUnitario: '0',
              subtotal: '100.00',
            },
          },
        },
      })

      await db.producto.delete({ where: { id: producto.id } })

      const item = await db.itemVenta.findFirstOrThrow()
      expect(item.productoId).toBeNull()
      expect(item.codigoInterno).toBe('SNAP-2')
      expect(item.precioUnitario.toString()).toBe('100')
    })
  })
})

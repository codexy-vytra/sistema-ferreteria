import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { registrarVenta } from '@/modules/ventas/application/registrar-venta'
import { crearRepoVentas } from '@/modules/ventas/infrastructure/ventas.prisma.repo'
import { ProductoDeVentaInexistenteError } from '@/modules/ventas/domain/errores'
import type { VentaSolicitud } from '@/modules/ventas/contratos'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * El registro de una venta contra la base real.
 *
 * Nada de esto se puede verificar con un doble de prueba: lo que se prueba acá
 * son invariantes del motor —el `UNIQUE` que impide duplicar una venta, el
 * descuento de stock que no puede entregar la misma unidad dos veces, la
 * transacción que no deja media venta grabada—. Un mock los daría todos por
 * buenos.
 */

const repo = crearRepoVentas(db)

let usuarioId: string

async function crearProducto(
  codigoInterno: string,
  opciones: {
    stock?: string
    costo?: string
    stockMinimo?: string
    /** Con proveedor, el artículo se puede anotar solo al llegar al mínimo. */
    conProveedor?: boolean
  } = {},
) {
  const producto = await db.producto.create({
    data: {
      codigoInterno,
      nombre: `PRODUCTO ${codigoInterno}`,
      textoBusqueda: `producto ${codigoInterno.toLowerCase()}`,
      costo: opciones.costo ?? '600.0000',
      precioLista: '1120.00',
      precioEfectivo: '1000.00',
      stock: opciones.stock ?? '0',
      stockMinimo: opciones.stockMinimo ?? '0',
    },
  })

  if (opciones.conProveedor === true) {
    const proveedor = await db.proveedor.create({ data: { nombre: `PROV ${codigoInterno}` } })
    await db.productoProveedor.create({
      data: {
        productoId: producto.id,
        proveedorId: proveedor.id,
        codigoProveedor: `C-${codigoInterno}`,
        esPrincipal: true,
      },
    })
  }
  return producto
}

function solicitud(parcial: Partial<VentaSolicitud> = {}): VentaSolicitud {
  return {
    clientRequestId: crypto.randomUUID(),
    medio: 'EFECTIVO',
    recibido: null,
    cobrado: null,
    fechaCliente: null,
    items: [
      {
        codigoInterno: 'A1',
        nombre: 'PRODUCTO A1',
        medida: null,
        cantidad: 2,
        precioEfectivo: '1000.00',
        precioLista: '1120.00',
      },
    ],
    ...parcial,
  }
}

const cobrar = (s: VentaSolicitud) => registrarVenta(s, usuarioId, { repo })

beforeAll(async () => {
  await db.$connect()
})

beforeEach(async () => {
  await limpiarBase()
  const usuario = await db.usuario.create({
    data: { usuario: 'tester-ventas', nombre: 'Tester', passwordHash: 'x', rol: 'ADMIN' },
  })
  usuarioId = usuario.id
})

afterAll(async () => {
  await cerrarBase()
})

describe('registrar una venta', () => {
  it('graba la venta, su renglón y su pago', async () => {
    await crearProducto('A1')

    const venta = await cobrar(solicitud({ recibido: '5000.00' }))

    expect(venta.numero).toBe(1)
    expect(venta.total).toBe('2000.00')
    expect(venta.vuelto).toBe('3000.00')

    const guardada = await db.venta.findUniqueOrThrow({
      where: { id: venta.id },
      include: { items: true, pagos: true },
    })
    expect(guardada.items).toHaveLength(1)
    expect(guardada.items[0]?.subtotal.toString()).toBe('2000')
    expect(guardada.pagos[0]?.medio).toBe('EFECTIVO')
    expect(guardada.pagos[0]?.monto.toString()).toBe('2000')
    expect(guardada.pagos[0]?.vuelto?.toString()).toBe('3000')
  })

  it('el costo sale de la base y no de lo que mandó el navegador', async () => {
    // El vendedor ni siquiera recibe el costo: es el dato más sensible del
    // negocio. De él sale el margen histórico, así que se lee del catálogo.
    await crearProducto('A1', { costo: '637.5000' })

    const venta = await cobrar(solicitud())

    const guardada = await db.venta.findUniqueOrThrow({
      where: { id: venta.id },
      include: { items: true },
    })
    expect(guardada.items[0]?.costoUnitario.toString()).toBe('637.5')
    expect(guardada.costoTotal.toString()).toBe('1275')
  })

  it('congela el nombre y el precio: cambiar el producto después no cambia la venta', async () => {
    const producto = await crearProducto('A1')
    const venta = await cobrar(solicitud())

    await db.producto.update({
      where: { id: producto.id },
      data: { nombre: 'OTRO NOMBRE', precioEfectivo: '9999.00', precioLista: '9999.00' },
    })

    const guardada = await db.venta.findUniqueOrThrow({
      where: { id: venta.id },
      include: { items: true },
    })
    expect(guardada.items[0]?.nombre).toBe('PRODUCTO A1')
    expect(guardada.items[0]?.precioUnitario.toString()).toBe('1000')
    expect(guardada.items[0]?.precioListaSnap.toString()).toBe('1120')
    expect(guardada.total.toString()).toBe('2000')
  })

  it('la venta sigue en pie aunque se borre el producto: la relación es blanda', async () => {
    const producto = await crearProducto('A1')
    const venta = await cobrar(solicitud())

    await db.movimientoStock.deleteMany({ where: { productoId: producto.id } })
    await db.producto.delete({ where: { id: producto.id } })

    const guardada = await db.venta.findUniqueOrThrow({
      where: { id: venta.id },
      include: { items: true },
    })
    expect(guardada.items[0]?.productoId).toBeNull()
    expect(guardada.items[0]?.nombre).toBe('PRODUCTO A1')
  })

  it('cobra el precio de lista cuando se paga con tarjeta', async () => {
    await crearProducto('A1')

    const venta = await cobrar(solicitud({ medio: 'TARJETA_CREDITO' }))

    expect(venta.total).toBe('2240.00')
  })

  it('no graba nada si un código del carrito no existe', async () => {
    await expect(cobrar(solicitud())).rejects.toThrow(ProductoDeVentaInexistenteError)
    expect(await db.venta.count()).toBe(0)
  })
})

describe('idempotencia: un reintento no cobra dos veces', () => {
  it('cinco envíos simultáneos con el mismo identificador dejan UNA venta', async () => {
    await crearProducto('A1')
    const misma = solicitud()

    const respuestas = await Promise.all(Array.from({ length: 5 }, () => cobrar(misma)))

    expect(await db.venta.count()).toBe(1)
    // Las cinco respuestas apuntan a la misma venta: el cliente puede sacarla
    // de la cola sin importar cuál llegó primero.
    expect(new Set(respuestas.map((r) => r.id)).size).toBe(1)
    expect(respuestas.filter((r) => r.repetida)).toHaveLength(4)
  })

  it('tampoco duplica cuando los envíos llegan uno después del otro', async () => {
    await crearProducto('A1')
    const misma = solicitud()

    const primera = await cobrar(misma)
    const segunda = await cobrar(misma)

    expect(segunda.id).toBe(primera.id)
    expect(segunda.repetida).toBe(true)
    expect(await db.venta.count()).toBe(1)
  })

  it('el reintento tampoco descuenta el stock dos veces', async () => {
    const producto = await crearProducto('A1', { stock: '10' })
    const misma = solicitud()

    await cobrar(misma)
    await cobrar(misma)

    const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
    expect(despues.stock.toString()).toBe('8')
    expect(await db.movimientoStock.count()).toBe(1)
  })
})

describe('el stock se descuenta de forma atómica', () => {
  it('descuenta y anota el movimiento con el saldo resultante', async () => {
    const producto = await crearProducto('A1', { stock: '10' })

    const venta = await cobrar(solicitud())

    const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
    expect(despues.stock.toString()).toBe('8')

    const movimiento = await db.movimientoStock.findFirstOrThrow({ where: { ventaId: venta.id } })
    expect(movimiento.tipo).toBe('VENTA')
    expect(movimiento.cantidad.toString()).toBe('-2')
    expect(movimiento.saldoResultante.toString()).toBe('8')
  })

  it('con tres cajas vendiendo lo mismo, no se entrega stock que no hay', async () => {
    // El caso que motiva todo: tres PCs en el mostrador vendiendo la última
    // unidad. Con un SELECT y después un UPDATE, las tres la venden.
    const producto = await crearProducto('A1', { stock: '2' })

    const unaUnidad = () =>
      cobrar(solicitud({ items: [{ ...solicitud().items[0]!, cantidad: 1 }] }))

    await Promise.all([unaUnidad(), unaUnidad(), unaUnidad()])

    const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
    expect(despues.stock.toString()).toBe('0')
    // Las tres ventas se registran —la mercadería se la llevaron igual—, pero
    // solo dos movieron el saldo, porque solo había dos unidades.
    expect(await db.venta.count()).toBe(3)
    expect(await db.movimientoStock.count()).toBe(2)
  })

  it('si no alcanza el stock, la venta se registra igual y no se anota un movimiento falso', async () => {
    // Hoy esto pasa en todas las ventas: el stock todavía no está cargado. Lo
    // que no puede pasar es que el libro mayor diga que se movió un saldo que
    // no existía, ni que se rechace una venta que el cliente ya se llevó.
    const producto = await crearProducto('A1', { stock: '1' })

    const venta = await cobrar(solicitud())

    const despues = await db.producto.findUniqueOrThrow({ where: { id: producto.id } })
    expect(despues.stock.toString()).toBe('1')
    expect(await db.movimientoStock.count()).toBe(0)
    expect(await db.venta.count()).toBe(1)
    expect(venta.total).toBe('2000.00')
  })

  it('la popularidad sube con cada venta, haya stock o no: ordena la búsqueda', async () => {
    const conStock = await crearProducto('A1', { stock: '10' })
    const sinStock = await crearProducto('A2')

    await cobrar(
      solicitud({
        items: [
          { ...solicitud().items[0]!, codigoInterno: 'A1' },
          { ...solicitud().items[0]!, codigoInterno: 'A2', nombre: 'PRODUCTO A2' },
        ],
      }),
    )

    expect((await db.producto.findUniqueOrThrow({ where: { id: conStock.id } })).popularidad).toBe(
      1,
    )
    expect((await db.producto.findUniqueOrThrow({ where: { id: sinStock.id } })).popularidad).toBe(
      1,
    )
  })

  it('dos ventas con los mismos productos en orden inverso no se traban entre sí', async () => {
    // Sin ordenar los ítems por productoId, estas dos transacciones toman los
    // candados en orden opuesto y se bloquean mutuamente. El deadlock aparece
    // recién en producción, con las tres cajas andando.
    await crearProducto('A1', { stock: '50' })
    await crearProducto('A2', { stock: '50' })

    const base = solicitud().items[0]!
    const enUnOrden = solicitud({
      items: [
        { ...base, codigoInterno: 'A1' },
        { ...base, codigoInterno: 'A2', nombre: 'PRODUCTO A2' },
      ],
    })
    const enElOtro = solicitud({
      items: [
        { ...base, codigoInterno: 'A2', nombre: 'PRODUCTO A2' },
        { ...base, codigoInterno: 'A1' },
      ],
    })

    await Promise.all([cobrar(enUnOrden), cobrar(enElOtro)])

    expect(await db.venta.count()).toBe(2)
    expect(await db.movimientoStock.count()).toBe(4)
  })
})

describe('lo que queda después de vender', () => {
  it('devuelve el stock que quedó, para bajarlo en la lista sin recargar', async () => {
    await crearProducto('A1', { stock: '10' })

    const r = await cobrar(solicitud())

    expect(r.existencias).toEqual([{ codigoInterno: 'A1', stock: 8, anotado: false }])
  })

  it('una venta repetida no vuelve a bajar el número', async () => {
    // Ya descontó cuando se registró. Si devolviera existencias otra vez, la
    // pantalla restaría dos veces lo mismo.
    await crearProducto('A1', { stock: '10' })
    const pedido = solicitud()

    await cobrar(pedido)
    const segunda = await cobrar(pedido)

    expect(segunda.repetida).toBe(true)
    expect(segunda.existencias).toEqual([])
  })

  it('no informa stock del que no lo controla', async () => {
    const p = await crearProducto('A1', { stock: '10' })
    await db.producto.update({ where: { id: p.id }, data: { controlaStock: false } })

    const r = await cobrar(solicitud())

    expect(r.existencias).toEqual([])
  })
})

describe('el faltante se anota solo al llegar al mínimo', () => {
  it('la venta que cruza el mínimo lo anota', async () => {
    // Quedan 10, el mínimo son 8 y se venden 2: queda justo en 8, que ya es
    // "hay que pedir".
    await crearProducto('A1', { stock: '10', stockMinimo: '8', conProveedor: true })

    const r = await cobrar(solicitud())

    expect(r.existencias[0]?.anotado).toBe(true)
    const anotados = await db.faltante.findMany()
    expect(anotados).toHaveLength(1)
    expect(anotados[0]?.descripcion).toBe('PRODUCTO A1')
    expect(Number(anotados[0]?.cantidad)).toBe(8)
  })

  it('la venta siguiente no anota de nuevo', async () => {
    // Si anotara cada vez, la lista de pedidos se llenaría del mismo
    // artículo repetido todos los días.
    await crearProducto('A1', { stock: '10', stockMinimo: '8', conProveedor: true })

    await cobrar(solicitud())
    const segunda = await cobrar(solicitud())

    expect(segunda.existencias[0]?.anotado).toBe(false)
    expect(await db.faltante.count()).toBe(1)
  })

  it('una venta que no llega al mínimo no anota nada', async () => {
    await crearProducto('A1', { stock: '50', stockMinimo: '8', conProveedor: true })

    const r = await cobrar(solicitud())

    expect(r.existencias[0]?.anotado).toBe(false)
    expect(await db.faltante.count()).toBe(0)
  })

  it('sin proveedor no se anota: el renglón no lo vería nadie', async () => {
    await crearProducto('A1', { stock: '10', stockMinimo: '8' })

    const r = await cobrar(solicitud())

    expect(r.existencias[0]?.stock).toBe(8)
    expect(r.existencias[0]?.anotado).toBe(false)
    expect(await db.faltante.count()).toBe(0)
  })
})

describe('devoluciones', () => {
  const devuelve = (
    motivo: 'FALLADO' | 'NO_LE_SIRVIO',
    cantidad = -1,
  ): VentaSolicitud['items'][number] => ({
    codigoInterno: 'A1',
    nombre: 'PRODUCTO A1',
    medida: null,
    cantidad,
    precioEfectivo: '1000.00',
    precioLista: '1120.00',
    devolucion: { motivo, detalle: motivo === 'FALLADO' ? 'no enciende' : '' },
  })

  it('lo que no le sirvió vuelve al estante: de 4 pasa a 5', async () => {
    await crearProducto('A1', { stock: '4' })

    const venta = await cobrar(solicitud({ items: [devuelve('NO_LE_SIRVIO')] }))

    expect(venta.total).toBe('-1000.00')
    expect(venta.existencias).toEqual([{ codigoInterno: 'A1', stock: 5, anotado: false }])
    const producto = await db.producto.findUniqueOrThrow({ where: { codigoInterno: 'A1' } })
    expect(producto.stock.toString()).toBe('5')

    const movimiento = await db.movimientoStock.findFirstOrThrow({ where: { ventaId: venta.id } })
    expect(movimiento.tipo).toBe('DEVOLUCION')
    expect(movimiento.cantidad.toString()).toBe('1')
    expect(movimiento.saldoResultante.toString()).toBe('5')
  })

  it('lo fallado no vuelve al stock, y queda anotado con lo que tiene', async () => {
    await crearProducto('A1', { stock: '4' })

    const venta = await cobrar(solicitud({ items: [devuelve('FALLADO')] }))

    const producto = await db.producto.findUniqueOrThrow({ where: { codigoInterno: 'A1' } })
    expect(producto.stock.toString()).toBe('4')
    expect(await db.movimientoStock.count({ where: { ventaId: venta.id } })).toBe(0)

    const renglon = await db.itemVenta.findFirstOrThrow({ where: { ventaId: venta.id } })
    expect(renglon.cantidad.toString()).toBe('-1')
    expect(renglon.subtotal.toString()).toBe('-1000')
    expect(renglon.motivoDevolucion).toBe('FALLADO')
    expect(renglon.detalleDevolucion).toBe('no enciende')

    // La plata que sale: el pago va en negativo y sin vuelto.
    const pago = await db.pagoVenta.findFirstOrThrow({ where: { ventaId: venta.id } })
    expect(pago.monto.toString()).toBe('-1000')
    expect(pago.vuelto).toBeNull()
  })

  it('un cambio por otro igual: sale uno nuevo y el roto no vuelve', async () => {
    await crearProducto('A1', { stock: '4' })

    const venta = await cobrar(
      solicitud({ items: [devuelve('FALLADO'), { ...devuelve('FALLADO', 1), devolucion: null }] }),
    )

    expect(venta.total).toBe('0.00')
    const producto = await db.producto.findUniqueOrThrow({ where: { codigoInterno: 'A1' } })
    expect(producto.stock.toString()).toBe('3')
  })

  it('la base no deja grabar un renglón negativo sin motivo', async () => {
    const producto = await crearProducto('A1')
    const venta = await cobrar(solicitud())

    await expect(
      db.itemVenta.create({
        data: {
          ventaId: venta.id,
          productoId: producto.id,
          codigoInterno: 'A1',
          nombre: 'PRODUCTO A1',
          cantidad: '-1',
          precioUnitario: '1000',
          precioListaSnap: '1120',
          costoUnitario: '600',
          subtotal: '-1000',
        },
      }),
    ).rejects.toThrow(/chk_item_venta_devolucion/)
  })
})

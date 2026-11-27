import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { crearRepoEdicion } from '@/modules/catalogo/infrastructure/edicion.prisma.repo'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * Edición de un producto contra la base real.
 *
 * Lo que se verifica acá no se puede verificar con un doble de prueba: que el
 * historial de precios registre lo que tiene que registrar, y sobre todo que
 * NO registre lo que no pasó.
 */

const repo = crearRepoEdicion(db)

async function crearProducto() {
  const usuario = await db.usuario.create({
    data: { usuario: 'tester-edicion', nombre: 'Tester', passwordHash: 'x', rol: 'ADMIN' },
  })
  const producto = await db.producto.create({
    data: {
      codigoInterno: 'ED-1',
      nombre: 'CAÑO EPOXI 1/2',
      textoBusqueda: 'cano epoxi 1/2',
      costo: '46098.72',
      precioLista: '103080.43',
      precioEfectivo: '92036.10',
    },
  })
  return { usuarioId: usuario.id, productoId: producto.id }
}

const sinCambiarPlata = {
  nombre: 'CAÑO EPOXI 1/2 REFORZADO',
  marca: 'DISTRIPLUS',
  medida: '1/2',
  color: null,
  // Los mismos importes, pero escritos como los escribe el dominio: con la
  // cantidad de decimales que corresponde a cada uno.
  costo: '46098.7200',
  precioLista: '103080.43',
  precioEfectivo: '92036.10',
  activo: true,
  stock: '0',
  stockMinimo: '0',
  textoBusqueda: 'cano epoxi 1/2 reforzado',
}

const anterior = {
  costo: '46098.72',
  precioLista: '103080.43',
  precioEfectivo: '92036.10',
  stock: '0',
}

beforeAll(async () => {
  await db.$connect()
})

beforeEach(async () => {
  await limpiarBase()
})

afterAll(async () => {
  await cerrarBase()
})

describe('guardar la edición de un producto', () => {
  it('guarda los campos editados', async () => {
    const { usuarioId, productoId } = await crearProducto()

    await repo.guardar(productoId, sinCambiarPlata, anterior, usuarioId)

    const guardado = await db.producto.findUniqueOrThrow({ where: { id: productoId } })
    expect(guardado.nombre).toBe('CAÑO EPOXI 1/2 REFORZADO')
    expect(guardado.marca).toBe('DISTRIPLUS')
    expect(guardado.medida).toBe('1/2')
  })

  it('marca el precio como MANUAL para que el recálculo masivo no lo pise', async () => {
    const { usuarioId, productoId } = await crearProducto()

    await repo.guardar(productoId, sinCambiarPlata, anterior, usuarioId)

    const guardado = await db.producto.findUniqueOrThrow({ where: { id: productoId } })
    expect(guardado.origenPrecio).toBe('MANUAL')
  })

  it('NO anota en el historial si los importes no cambiaron, aunque se escriban distinto', async () => {
    // El bug que motivó este test: Prisma devuelve el costo como "46098.72" y
    // el dominio lo escribe como "46098.7200". Comparándolos como texto son
    // distintos, así que cambiarle la marca a un producto registraba un cambio
    // de precio que nunca ocurrió.
    const { usuarioId, productoId } = await crearProducto()

    await repo.guardar(productoId, sinCambiarPlata, anterior, usuarioId)

    expect(await db.historialPrecio.count()).toBe(0)
  })

  it('no toca la fecha del costo si el costo no cambió', async () => {
    const { usuarioId, productoId } = await crearProducto()

    await repo.guardar(productoId, sinCambiarPlata, anterior, usuarioId)

    const guardado = await db.producto.findUniqueOrThrow({ where: { id: productoId } })
    expect(guardado.costoActualizadoEn).toBeNull()
  })

  it('SÍ anota en el historial cuando cambia un precio de verdad', async () => {
    const { usuarioId, productoId } = await crearProducto()

    await repo.guardar(
      productoId,
      { ...sinCambiarPlata, precioLista: '120000.00', precioEfectivo: '107142.86' },
      anterior,
      usuarioId,
    )

    const historial = await db.historialPrecio.findMany()
    expect(historial).toHaveLength(1)
    expect(historial[0]?.motivo).toBe('EDICION_MANUAL')
    expect(historial[0]?.precioListaAnterior?.toString()).toBe('103080.43')
    expect(historial[0]?.precioListaNuevo?.toString()).toBe('120000')
    expect(historial[0]?.usuarioId).toBe(usuarioId)
  })

  it('actualiza la fecha del costo cuando el costo cambia', async () => {
    const { usuarioId, productoId } = await crearProducto()

    await repo.guardar(
      productoId,
      { ...sinCambiarPlata, costo: '50000.0000' },
      anterior,
      usuarioId,
    )

    const guardado = await db.producto.findUniqueOrThrow({ where: { id: productoId } })
    expect(guardado.costoActualizadoEn).not.toBeNull()
  })

  it('el trigger sube el rev, así las otras PCs se enteran del cambio', async () => {
    const { usuarioId, productoId } = await crearProducto()
    const antes = await db.producto.findUniqueOrThrow({ where: { id: productoId } })

    await repo.guardar(productoId, sinCambiarPlata, anterior, usuarioId)

    const despues = await db.producto.findUniqueOrThrow({ where: { id: productoId } })
    expect(despues.rev).toBeGreaterThan(antes.rev)
  })

  it('devuelve null si el producto no existe', async () => {
    expect(await repo.actual('NO-EXISTE')).toBeNull()
  })
})

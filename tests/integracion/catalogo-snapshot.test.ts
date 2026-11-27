import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { crearRepoCatalogo } from '@/modules/catalogo/infrastructure/catalogo.prisma.repo'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * El catálogo que baja a las PCs, contra la base real.
 *
 * Dos cosas que solo se ven en Postgres: la consulta única que arma el
 * catálogo (joins, la lista de otros precios en JSON) y los triggers que
 * hacen subir la versión. Si la versión no sube cuando algo cambia, las PCs
 * se quedan mostrando lo de antes creyendo que está al día.
 */

const repo = crearRepoCatalogo(db)

async function producto(
  codigoInterno: string,
  opciones: { orden: number; subcategoria?: string; costo?: string } = { orden: 0 },
) {
  return db.producto.create({
    data: {
      codigoInterno,
      nombre: `PRODUCTO ${codigoInterno}`,
      textoBusqueda: `producto ${codigoInterno}`,
      costo: opciones.costo ?? '600.0000',
      precioLista: '1120.00',
      precioEfectivo: '1000.00',
      orden: opciones.orden,
      subcategoria: opciones.subcategoria ?? null,
    },
  })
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

describe('el catálogo', () => {
  it('trae el proveedor principal y los otros precios, en una sola consulta', async () => {
    const p = await producto('A1', { orden: 1000 })
    const proveedor = await db.proveedor.create({ data: { nombre: 'CENTRO BULONERIA' } })
    await db.productoProveedor.create({
      data: {
        productoId: p.id,
        proveedorId: proveedor.id,
        codigoProveedor: 'CB-1',
        esPrincipal: true,
      },
    })
    await db.precioPorCantidad.create({
      data: {
        productoId: p.id,
        cantidad: 1,
        unidad: 'KG',
        nota: '≈ 480 u',
        costo: '5355.1700',
        precioLista: '11611.72',
        precioEfectivo: '10367.61',
      },
    })
    await db.precioPorCantidad.create({
      data: {
        productoId: p.id,
        cantidad: 100,
        precioLista: '4535.83',
        precioEfectivo: '4049.85',
      },
    })

    const { productos } = await repo.snapshot(true)

    expect(productos).toHaveLength(1)
    expect(productos[0]).toMatchObject({
      c: 'A1',
      g: 'CENTRO BULONERIA',
      q: 'CB-1',
      k: '600.0000',
    })
    expect(productos[0]!.ot).toEqual([
      {
        i: expect.any(String),
        c: 1,
        u: 'KG',
        p: null,
        n: '≈ 480 u',
        l: '11611.72',
        e: '10367.61',
        k: '5355.1700',
      },
      {
        i: expect.any(String),
        c: 100,
        u: 'UN',
        p: null,
        n: null,
        l: '4535.83',
        e: '4049.85',
        k: null,
      },
    ])
  })

  it('sin permiso, los costos no viajan: ni el del artículo ni el de sus otros precios', async () => {
    const p = await producto('A1', { orden: 1000 })
    await db.precioPorCantidad.create({
      data: { productoId: p.id, cantidad: 100, costo: '1', precioLista: '2', precioEfectivo: '2' },
    })

    const { productos, incluyeCostos } = await repo.snapshot(false)

    expect(incluyeCostos).toBe(false)
    expect(productos[0]!.k).toBeNull()
    expect(productos[0]!.ot[0]!.k).toBeNull()
  })

  it('el principio de la lista no corta una sección por la mitad', async () => {
    await producto('A1', { orden: 1000, subcategoria: 'ARANDELAS' })
    await producto('A2', { orden: 2000, subcategoria: 'ARANDELAS' })
    await producto('B1', { orden: 3000, subcategoria: 'BULONES' })
    await producto('B2', { orden: 4000, subcategoria: 'BULONES' })

    const principio = await repo.snapshot(true, { primeros: 3 })

    expect(principio.parcial).toBe(true)
    expect(principio.productos.map((p) => p.c)).toEqual(['A1', 'A2'])
    // El total es el del catálogo entero, para poder decir "2 de 4".
    expect(principio.total).toBe(4)
  })
})

describe('de dónde sale el costo', () => {
  it('dice de qué artículo sale y por cuánto se divide, sin ceros de más', async () => {
    const bolsa = await producto('B', { orden: 1000 })
    const taco = await producto('T', { orden: 2000 })
    const cano = await producto('C', { orden: 3000 })
    await db.producto.update({
      where: { id: taco.id },
      data: { costoDesdeId: bolsa.id, costoDivisor: '500' },
    })
    await db.producto.update({
      where: { id: cano.id },
      data: { costoDesdeId: bolsa.id, costoDivisor: '2.5' },
    })

    const { productos } = await repo.snapshot(false)
    const de = (c: string) => productos.find((p) => p.c === c)!.cd

    expect(de('B')).toBeNull()
    expect(de('T')).toEqual({ c: 'B', i: null, d: '500' })
    expect(de('C')).toEqual({ c: 'B', i: null, d: '2.5' })
  })
})

describe('la versión del catálogo', () => {
  it('sube al cambiar un precio', async () => {
    const p = await producto('A1', { orden: 1000 })
    const antes = await repo.version()
    await db.producto.update({ where: { id: p.id }, data: { precioEfectivo: '1100.00' } })
    expect((await repo.version()).rev).not.toBe(antes.rev)
  })

  it('sube al asignarle un proveedor, aunque el producto no se toque', async () => {
    const p = await producto('A1', { orden: 1000 })
    const proveedor = await db.proveedor.create({ data: { nombre: 'BULOSUR' } })
    const antes = await repo.version()

    await db.productoProveedor.create({
      data: {
        productoId: p.id,
        proveedorId: proveedor.id,
        codigoProveedor: 'F-1',
        esPrincipal: true,
      },
    })

    expect((await repo.version()).rev).not.toBe(antes.rev)
  })

  it('sube al renombrar al proveedor: cambia lo que se ve en sus artículos', async () => {
    const p = await producto('A1', { orden: 1000 })
    const proveedor = await db.proveedor.create({ data: { nombre: 'BULONERIA' } })
    await db.productoProveedor.create({
      data: {
        productoId: p.id,
        proveedorId: proveedor.id,
        codigoProveedor: 'B-1',
        esPrincipal: true,
      },
    })
    const antes = await repo.version()

    await db.proveedor.update({
      where: { id: proveedor.id },
      data: { nombre: 'CENTRO BULONERIA' },
    })

    expect((await repo.version()).rev).not.toBe(antes.rev)
  })

  it('sube al cambiar un precio a otra cantidad', async () => {
    const p = await producto('A1', { orden: 1000 })
    const caja = await db.precioPorCantidad.create({
      data: { productoId: p.id, cantidad: 200, precioLista: '2', precioEfectivo: '2' },
    })
    const antes = await repo.version()

    await db.precioPorCantidad.update({ where: { id: caja.id }, data: { precioEfectivo: '3' } })

    expect((await repo.version()).rev).not.toBe(antes.rev)
  })

  it('una baja también es un cambio', async () => {
    const p = await producto('A1', { orden: 1000 })
    await producto('A2', { orden: 2000 })
    const antes = await repo.version()

    await db.producto.update({ where: { id: p.id }, data: { eliminadoEn: new Date() } })

    const despues = await repo.version()
    expect(despues.rev).not.toBe(antes.rev)
    expect(despues.total).toBe(1)
  })
})

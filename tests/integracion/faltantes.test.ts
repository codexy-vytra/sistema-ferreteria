import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  anotarFaltante,
  borrarFaltante,
  cambiarEstadoFaltante,
  CantidadInvalidaError,
  FaltanteInexistenteError,
  TransicionInvalidaError,
} from '@/modules/faltantes/application/gestionar-faltantes'
import { crearRepoFaltantes } from '@/modules/faltantes/infrastructure/faltantes.prisma.repo'
import type { AnotarFaltante } from '@/modules/faltantes/contratos'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * La lista de faltantes contra la base real.
 *
 * Lo que se prueba acá vive en el motor: el índice parcial único que hace que
 * anotar dos veces el mismo artículo sume la cantidad en vez de dejar dos
 * renglones, incluso con dos cajas anotando a la vez. Un mock no probaría nada
 * de eso.
 */

const repo = crearRepoFaltantes(db)

let usuarioId: string
let proveedorA: string
let proveedorB: string

function datos(parcial: Partial<AnotarFaltante> = {}): AnotarFaltante {
  return {
    codigoInterno: 'A1',
    descripcion: 'TORNILLO BASTIDOR 1/4',
    proveedorId: proveedorA,
    cantidad: 2,
    notas: null,
    ...parcial,
  }
}

const anotar = (d: AnotarFaltante) => anotarFaltante(d, usuarioId, { repo })

beforeAll(async () => {
  await db.$connect()
})

beforeEach(async () => {
  await limpiarBase()
  const usuario = await db.usuario.create({
    data: { usuario: 'tester-faltantes', nombre: 'Tester', passwordHash: 'x', rol: 'ADMIN' },
  })
  usuarioId = usuario.id
  proveedorA = (await db.proveedor.create({ data: { nombre: 'FERRALSUR' } })).id
  proveedorB = (await db.proveedor.create({ data: { nombre: 'FERLAX' } })).id
  await db.producto.create({
    data: { codigoInterno: 'A1', nombre: 'TORNILLO BASTIDOR 1/4', textoBusqueda: 'tornillo' },
  })
})

afterAll(async () => {
  await cerrarBase()
})

describe('anotar un faltante', () => {
  it('lo deja por pedir, con quien lo anotó', async () => {
    await anotar(datos())

    const f = await db.faltante.findFirstOrThrow()
    expect(f.estado).toBe('PENDIENTE')
    expect(f.cantidad.toString()).toBe('2')
    expect(f.anotadoPorId).toBe(usuarioId)
    expect(f.descripcion).toBe('TORNILLO BASTIDOR 1/4')
  })

  it('lo engancha al producto del catálogo por su código', async () => {
    await anotar(datos())
    const f = await db.faltante.findFirstOrThrow()
    expect(f.productoId).not.toBeNull()
    expect(f.codigoInterno).toBe('A1')
  })

  it('acepta algo que no está en el catálogo', async () => {
    await anotar(datos({ codigoInterno: null, descripcion: 'LO QUE PIDIÓ EL DE LA ESQUINA' }))

    const f = await db.faltante.findFirstOrThrow()
    expect(f.productoId).toBeNull()
    expect(f.descripcion).toBe('LO QUE PIDIÓ EL DE LA ESQUINA')
  })

  it('acepta no saber todavía a quién pedírselo', async () => {
    await anotar(datos({ proveedorId: null }))
    expect((await db.faltante.findFirstOrThrow()).proveedorId).toBeNull()
  })

  it('rechaza una cantidad de cero', async () => {
    await expect(anotar(datos({ cantidad: 0 }))).rejects.toThrow(CantidadInvalidaError)
    expect(await db.faltante.count()).toBe(0)
  })
})

describe('anotar dos veces el mismo artículo', () => {
  it('SUMA la cantidad en vez de dejar dos renglones', async () => {
    await anotar(datos({ cantidad: 2 }))
    await anotar(datos({ cantidad: 3 }))

    const faltantes = await db.faltante.findMany()
    expect(faltantes).toHaveLength(1)
    expect(faltantes[0]?.cantidad.toString()).toBe('5')
  })

  it('también cuando los dos llegan a la vez', async () => {
    // Es el caso que el índice parcial único está para impedir: dos cajas
    // anotando el mismo artículo en el mismo momento.
    await Promise.all([anotar(datos({ cantidad: 1 })), anotar(datos({ cantidad: 1 }))])

    const faltantes = await db.faltante.findMany()
    expect(faltantes).toHaveLength(1)
    expect(faltantes[0]?.cantidad.toString()).toBe('2')
  })

  it('no suma si es para otro proveedor: son dos pedidos distintos', async () => {
    await anotar(datos({ proveedorId: proveedorA }))
    await anotar(datos({ proveedorId: proveedorB }))

    expect(await db.faltante.count()).toBe(2)
  })

  it('no suma contra uno que ya se pidió: ese quedó como historia', async () => {
    await anotar(datos({ cantidad: 2 }))
    const primero = await db.faltante.findFirstOrThrow()
    await cambiarEstadoFaltante(primero.id, 'PEDIDO', { repo })

    await anotar(datos({ cantidad: 1 }))

    const faltantes = await db.faltante.findMany({ orderBy: { creadoEn: 'asc' } })
    expect(faltantes).toHaveLength(2)
    expect(faltantes.map((f) => f.estado)).toEqual(['PEDIDO', 'PENDIENTE'])
  })

  it('la nota nueva no borra la que ya estaba escrita', async () => {
    await anotar(datos({ notas: 'lo pidió un cliente' }))
    await anotar(datos({ notas: null }))

    expect((await db.faltante.findFirstOrThrow()).notas).toBe('lo pidió un cliente')
  })
})

describe('cambiar el estado', () => {
  async function unFaltante() {
    await anotar(datos())
    return (await db.faltante.findFirstOrThrow()).id
  }

  it('al marcarlo pedido guarda cuándo, con el reloj del servidor', async () => {
    const id = await unFaltante()
    await cambiarEstadoFaltante(id, 'PEDIDO', { repo })

    const f = await db.faltante.findUniqueOrThrow({ where: { id } })
    expect(f.estado).toBe('PEDIDO')
    expect(f.pedidoEn).not.toBeNull()
  })

  it('rechaza una transición que no existe, aunque llegue del navegador', async () => {
    const id = await unFaltante()
    await cambiarEstadoFaltante(id, 'CANCELADO', { repo })

    await expect(cambiarEstadoFaltante(id, 'RECIBIDO', { repo })).rejects.toThrow(
      TransicionInvalidaError,
    )
  })

  it('falla si el faltante no existe', async () => {
    await expect(
      cambiarEstadoFaltante('00000000-0000-4000-8000-000000000000', 'PEDIDO', { repo }),
    ).rejects.toThrow(FaltanteInexistenteError)
  })

  it('borrar lo saca de la lista', async () => {
    const id = await unFaltante()
    await borrarFaltante(id, { repo })
    expect(await db.faltante.count()).toBe(0)
  })
})

describe('la lista agrupada por proveedor', () => {
  it('pone arriba a los proveedores con más cosas por pedir', async () => {
    await anotar(datos({ proveedorId: proveedorB, codigoInterno: null, descripcion: 'UNA COSA' }))
    await anotar(datos({ proveedorId: proveedorA, codigoInterno: null, descripcion: 'OTRA' }))
    await anotar(datos({ proveedorId: proveedorA, codigoInterno: 'A1' }))

    const grupos = await repo.listar({ soloAbiertos: true })

    expect(grupos[0]?.proveedor).toBe('FERRALSUR')
    expect(grupos[0]?.porPedir).toBe(2)
    expect(grupos[1]?.proveedor).toBe('FERLAX')
  })

  it('manda al final lo que todavía no tiene proveedor', async () => {
    await anotar(datos({ proveedorId: null, codigoInterno: null, descripcion: 'SIN DUEÑO' }))
    await anotar(datos({ proveedorId: proveedorA }))

    const grupos = await repo.listar({ soloAbiertos: true })
    expect(grupos.at(-1)?.proveedor).toBe('Sin proveedor')
  })

  it('con soloAbiertos deja afuera lo recibido y lo cancelado', async () => {
    await anotar(datos())
    const id = (await db.faltante.findFirstOrThrow()).id
    await cambiarEstadoFaltante(id, 'RECIBIDO', { repo })

    expect(await repo.listar({ soloAbiertos: true })).toHaveLength(0)
    expect(await repo.listar({ soloAbiertos: false })).toHaveLength(1)
  })

  it('propone el proveedor principal del producto', async () => {
    const producto = await db.producto.findUniqueOrThrow({ where: { codigoInterno: 'A1' } })
    await db.productoProveedor.create({
      data: { productoId: producto.id, proveedorId: proveedorB, codigoProveedor: 'X1' },
    })

    expect(await repo.proveedorSugerido('A1')).toBe(proveedorB)
  })

  it('la venta sigue en pie si se borra el producto anotado', async () => {
    await anotar(datos())
    await db.producto.deleteMany({ where: { codigoInterno: 'A1' } })

    const f = await db.faltante.findFirstOrThrow()
    expect(f.productoId).toBeNull()
    expect(f.descripcion).toBe('TORNILLO BASTIDOR 1/4')
  })
})

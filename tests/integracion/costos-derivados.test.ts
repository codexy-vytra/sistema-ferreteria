import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { editarProducto, CostoDerivadoError } from '@/modules/catalogo/application/editar-producto'
import { crearRepoEdicion } from '@/modules/catalogo/infrastructure/edicion.prisma.repo'
import { aplicarAumento } from '@/modules/precios/application/aumentar-por-proveedor'
import {
  cambiarCostoDeLaCaja,
  propagarCostos,
} from '@/modules/precios/application/costos-derivados'
import { crearRepoAumento } from '@/modules/precios/infrastructure/aumento.prisma.repo'
import { crearRepoCostosDerivados } from '@/modules/precios/infrastructure/costos-derivados.prisma.repo'
import { Dinero } from '@/shared/dominio/dinero'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * Los costos que salen de la medida cerrada, contra la base real.
 *
 * Lo que importa se ve recién con la base: que al cambiar el rollo se
 * recalcule el metro --y no otro--, que quede en el historial, y que los
 * CHECK impidan un vínculo sin sentido.
 */

const repo = crearRepoCostosDerivados(db)
let usuarioId: string

async function producto(
  codigoInterno: string,
  datos: { costo: string; lista: string; efectivo: string; unidades?: number },
) {
  return db.producto.create({
    data: {
      codigoInterno,
      nombre: `PRODUCTO ${codigoInterno}`,
      textoBusqueda: `producto ${codigoInterno}`,
      costo: datos.costo,
      precioLista: datos.lista,
      precioEfectivo: datos.efectivo,
      unidadesPorPrecio: datos.unidades ?? null,
    },
  })
}

beforeAll(async () => {
  await db.$connect()
})

beforeEach(async () => {
  await limpiarBase()
  usuarioId = (
    await db.usuario.create({
      data: { usuario: 'tester-costos', nombre: 'Tester', passwordHash: 'x', rol: 'ADMIN' },
    })
  ).id
})

afterAll(async () => {
  await cerrarBase()
})

describe('el metro sale del rollo', () => {
  it('al cambiar el rollo, el metro se recalcula y mantiene su ganancia', async () => {
    const rollo = await producto('ROLLO', {
      costo: '44965',
      lista: '91404.84',
      efectivo: '81611.47',
    })
    const metro = await producto('METRO', {
      costo: '449.65',
      lista: '1523.41',
      efectivo: '1360.19',
    })
    await db.producto.update({
      where: { id: metro.id },
      data: { costoDesdeId: rollo.id, costoDivisor: '100' },
    })

    // Sube el rollo un 10%.
    await db.producto.update({ where: { id: rollo.id }, data: { costo: '49461.5' } })
    const cambios = await propagarCostos({ productos: [rollo.id], cantidades: [] }, usuarioId, {
      repo,
    })

    expect(cambios.map((c) => c.codigoInterno)).toEqual(['METRO'])
    const despues = await db.producto.findUniqueOrThrow({ where: { id: metro.id } })
    expect(despues.costo.toString()).toBe('494.615')
    expect(despues.precioEfectivo.toString()).toBe('1496.21')

    const historial = await db.historialPrecio.findFirstOrThrow({ where: { productoId: metro.id } })
    expect(historial.motivo).toBe('COSTO_DERIVADO')
  })

  it('si el costo ya es el que corresponde, no se toca: no ensucia el historial', async () => {
    const rollo = await producto('ROLLO', { costo: '44965', lista: '1', efectivo: '1' })
    const metro = await producto('METRO', { costo: '449.65', lista: '1', efectivo: '1' })
    await db.producto.update({
      where: { id: metro.id },
      data: { costoDesdeId: rollo.id, costoDivisor: '100' },
    })

    const cambios = await propagarCostos('todos', usuarioId, { repo })

    expect(cambios).toEqual([])
    expect(await db.historialPrecio.count()).toBe(0)
  })

  it('la base no deja que un artículo saque el costo de sí mismo', async () => {
    const p = await producto('A', { costo: '1', lista: '1', efectivo: '1' })
    await expect(
      db.producto.update({ where: { id: p.id }, data: { costoDesdeId: p.id, costoDivisor: '2' } }),
    ).rejects.toThrow(/chk_costo_desde_no_si_mismo/)
  })

  it('ni un vínculo sin divisor', async () => {
    const a = await producto('A', { costo: '1', lista: '1', efectivo: '1' })
    const b = await producto('B', { costo: '1', lista: '1', efectivo: '1' })
    await expect(
      db.producto.update({ where: { id: b.id }, data: { costoDesdeId: a.id } }),
    ).rejects.toThrow(/chk_costo_desde_con_divisor/)
  })
})

describe('el tornillo por 10 sale de su caja', () => {
  async function tornilloConCaja() {
    const tornillo = await producto('T1', {
      costo: '140.955',
      lista: '315.74',
      efectivo: '281.91',
      unidades: 10,
    })
    const caja = await db.precioPorCantidad.create({
      data: {
        productoId: tornillo.id,
        cantidad: 200,
        presentacion: 'caja',
        costo: '2819.1',
        precioLista: '6876.80',
        precioEfectivo: '6140.00',
      },
    })
    await db.producto.update({
      where: { id: tornillo.id },
      data: { costoDesdePrecioId: caja.id, costoDivisor: '20' },
    })
    return { tornillo, caja }
  }

  it('se carga el costo de la caja y el de a diez se recalcula', async () => {
    const { tornillo, caja } = await tornilloConCaja()

    const resultado = await cambiarCostoDeLaCaja(tornillo.id, Dinero.desde('3101.01'), usuarioId, {
      repo,
    })

    // La caja mantiene su ganancia: subió un 10%.
    expect(resultado?.caja.precioEfectivo.aString()).toBe('6754.00')
    const cajaGuardada = await db.precioPorCantidad.findUniqueOrThrow({ where: { id: caja.id } })
    expect(cajaGuardada.costo?.toString()).toBe('3101.01')

    const despues = await db.producto.findUniqueOrThrow({ where: { id: tornillo.id } })
    expect(despues.costo.toString()).toBe('155.0505')
    expect(despues.precioEfectivo.toString()).toBe('310.1')
  })

  it('el costo de a diez no se cambia a mano desde el lápiz', async () => {
    await tornilloConCaja()

    await expect(
      editarProducto(
        {
          codigoInterno: 'T1',
          nombre: 'PRODUCTO T1',
          marca: null,
          medida: null,
          color: null,
          costo: '999',
          precioLista: '315.74',
          stock: '0',
          stockMinimo: '0',
          activo: true,
          costoDeLaCaja: null,
        },
        usuarioId,
        { repo: crearRepoEdicion(db), calcularEfectivo: (lista) => lista },
      ),
    ).rejects.toThrow(CostoDerivadoError)
  })

  it('en un aumento, el de a diez no recibe el porcentaje: sube con su caja', async () => {
    const { tornillo } = await tornilloConCaja()
    const proveedor = await db.proveedor.create({ data: { nombre: 'LUCAS' } })
    await db.productoProveedor.create({
      data: { productoId: tornillo.id, proveedorId: proveedor.id, codigoProveedor: 'L-1' },
    })

    const vista = await aplicarAumento(proveedor.id, '10', usuarioId, crearRepoAumento(db), repo)

    expect(vista.siguenASuMedidaCerrada).toBe(1)
    const despues = await db.producto.findUniqueOrThrow({ where: { id: tornillo.id } })
    // La caja subió un 10% (2819,10 -> 3101,01) y el tornillo la siguió:
    // 3101,01 / 20. No recibió el 10% por su cuenta además.
    expect(despues.costo.toString()).toBe('155.0505')
  })
})

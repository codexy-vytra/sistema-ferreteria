import { describe, expect, it, vi } from 'vitest'
import type { ParametrosRegla } from '../domain/calculadora'
import { DESCUENTO_EFECTIVO_SEGUN_PLANILLA } from '../domain/calculadora'
import { recalcularPrecios } from './recalcular-precios'
import type { PreciosNuevos, ProductoParaRecalcular, RepoPrecios } from './puertos'

const parametros: ParametrosRegla = {
  markupPct: '0',
  ivaPct: '0',
  descuentoEfectivoPct: DESCUENTO_EFECTIVO_SEGUN_PLANILLA,
  recargoFijo: '0',
  modoRedondeo: 'SIN_REDONDEO',
  pasoRedondeoLista: '1',
  pasoRedondeoEfectivo: '1',
}

/** Repositorio de mentira en memoria: el caso de uso no toca la base. */
function repoFalso(productos: ProductoParaRecalcular[], conRegla = true) {
  const guardados: PreciosNuevos[] = []
  const repo: RepoPrecios = {
    async reglaVigente() {
      return conRegla ? { id: 'r1', version: 1, parametros } : null
    },
    async traerLote(desdeId, cantidad) {
      const ordenados = [...productos].sort((a, b) => a.id.localeCompare(b.id))
      const inicio = desdeId ? ordenados.findIndex((p) => p.id === desdeId) + 1 : 0
      return ordenados.slice(inicio, inicio + cantidad)
    },
    async guardarLote(precios) {
      guardados.push(...precios)
    },
  }
  return { repo, guardados }
}

const producto = (
  id: string,
  lista: string,
  efectivo = '0.00',
  manual = false,
): ProductoParaRecalcular => ({
  id,
  codigoInterno: id,
  costo: '0',
  precioLista: lista,
  precioEfectivo: efectivo,
  precioEsManual: manual,
})

describe('recalcularPrecios', () => {
  it('calcula el efectivo de los productos que no lo tienen', async () => {
    const { repo, guardados } = repoFalso([producto('a', '1000'), producto('b', '2000')])

    const r = await recalcularPrecios(repo)

    expect(r).toEqual({
      revisados: 2,
      actualizados: 2,
      sinCambio: 0,
      omitidosPorSerManuales: 0,
    })
    expect(guardados).toEqual([
      { id: 'a', precioLista: '1000.00', precioEfectivo: '892.86' },
      { id: 'b', precioLista: '2000.00', precioEfectivo: '1785.71' },
    ])
  })

  it('no toca los que ya tienen el precio correcto', async () => {
    const { repo, guardados } = repoFalso([producto('a', '1000', '892.86')])

    const r = await recalcularPrecios(repo)

    expect(r.sinCambio).toBe(1)
    expect(r.actualizados).toBe(0)
    expect(guardados).toEqual([])
  })

  it('respeta los precios fijados a mano', async () => {
    const { repo, guardados } = repoFalso([
      producto('a', '1000'),
      producto('b', '2000', '1500.00', true),
    ])

    const r = await recalcularPrecios(repo)

    expect(r.omitidosPorSerManuales).toBe(1)
    expect(r.actualizados).toBe(1)
    expect(guardados.map((g) => g.id)).toEqual(['a'])
  })

  it('recorre todo el catálogo aunque entre en varios lotes', async () => {
    const productos = Array.from({ length: 25 }, (_, i) =>
      producto(String(i).padStart(3, '0'), '1000'),
    )
    const { repo, guardados } = repoFalso(productos)

    const r = await recalcularPrecios(repo, { tamanioLote: 10 })

    expect(r.revisados).toBe(25)
    expect(guardados).toHaveLength(25)
  })

  it('avanza por id y no por posición, así un lote recién escrito no se repite', async () => {
    const productos = Array.from({ length: 12 }, (_, i) =>
      producto(String(i).padStart(3, '0'), '1000'),
    )
    const { repo, guardados } = repoFalso(productos)

    await recalcularPrecios(repo, { tamanioLote: 5 })

    const ids = guardados.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length) // ninguno dos veces
    expect(ids).toHaveLength(12) // ninguno salteado
  })

  it('informa el avance', async () => {
    const productos = Array.from({ length: 20 }, (_, i) =>
      producto(String(i).padStart(3, '0'), '1000'),
    )
    const { repo } = repoFalso(productos)
    const alAvanzar = vi.fn()

    await recalcularPrecios(repo, { tamanioLote: 10, alAvanzar })

    expect(alAvanzar).toHaveBeenCalledTimes(2)
    expect(alAvanzar).toHaveBeenLastCalledWith(20)
  })

  it('falla con un mensaje útil si no hay regla activa', async () => {
    const { repo } = repoFalso([producto('a', '1000')], false)
    await expect(recalcularPrecios(repo)).rejects.toThrow(/regla de precios activa/)
  })

  it('con el catálogo vacío no hace nada y no explota', async () => {
    const { repo } = repoFalso([])
    const r = await recalcularPrecios(repo)
    expect(r.revisados).toBe(0)
  })
})

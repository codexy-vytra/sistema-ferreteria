import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { renombrarSubcategoria, SubcategoriaInexistenteError } from '@/modules/catalogo/application/renombrar-subcategoria'
import { crearRepoSubcategorias } from '@/modules/catalogo/infrastructure/subcategorias.prisma.repo'
import { cerrarBase, db, limpiarBase } from './db'

/**
 * Renombrar una sección contra la base real.
 *
 * La subcategoría no es una tabla: es un texto repetido en cada producto, y
 * renombrarla es un UPDATE masivo. Lo que se verifica acá es que toque
 * exactamente los artículos que tiene que tocar y ninguno más.
 */

const repo = crearRepoSubcategorias(db)

async function crear(codigoInterno: string, subcategoria: string | null) {
  await db.producto.create({
    data: {
      codigoInterno,
      nombre: `PRODUCTO ${codigoInterno}`,
      textoBusqueda: `producto ${codigoInterno}`,
      subcategoria,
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

describe('renombrar una sección', () => {
  it('cambia el nombre en todos sus artículos', async () => {
    await crear('1', 'CINTA AISLANTE')
    await crear('2', 'CINTA AISLANTE')
    await crear('3', 'DISCOS')

    const r = await renombrarSubcategoria({ anterior: 'CINTA AISLANTE', nueva: 'CINTAS AISLANTES' }, { repo })

    expect(r.afectados).toBe(2)
    expect(await db.producto.count({ where: { subcategoria: 'CINTAS AISLANTES' } })).toBe(2)
    expect(await db.producto.count({ where: { subcategoria: 'DISCOS' } })).toBe(1)
  })

  it('junta dos secciones cuando se le pone un nombre que ya existe', async () => {
    // Es la forma de arreglar la misma sección escrita de dos maneras.
    await crear('1', 'CINTA AISLANTE')
    await crear('2', 'CINTAS AISLANTES')

    const r = await renombrarSubcategoria({ anterior: 'CINTA AISLANTE', nueva: 'CINTAS AISLANTES' }, { repo })

    expect(r.afectados).toBe(1)
    expect(await db.producto.count({ where: { subcategoria: 'CINTAS AISLANTES' } })).toBe(2)
  })

  it('no toca los artículos sin sección', async () => {
    await crear('1', 'DISCOS')
    await crear('2', null)

    await renombrarSubcategoria({ anterior: 'DISCOS', nueva: 'DISCOS DIAMANTADOS' }, { repo })

    expect(await db.producto.count({ where: { subcategoria: null } })).toBe(1)
  })

  it('falla si la sección no existe, en vez de no hacer nada en silencio', async () => {
    await expect(
      renombrarSubcategoria({ anterior: 'NO EXISTE', nueva: 'OTRA' }, { repo }),
    ).rejects.toThrow(SubcategoriaInexistenteError)
  })

  it('el trigger sube el rev, así las otras PCs se enteran', async () => {
    await crear('1', 'DISCOS')
    const antes = await db.producto.findUniqueOrThrow({ where: { codigoInterno: '1' } })

    await renombrarSubcategoria({ anterior: 'DISCOS', nueva: 'DISCOS DIAMANTADOS' }, { repo })

    const despues = await db.producto.findUniqueOrThrow({ where: { codigoInterno: '1' } })
    expect(despues.rev).toBeGreaterThan(antes.rev)
  })
})

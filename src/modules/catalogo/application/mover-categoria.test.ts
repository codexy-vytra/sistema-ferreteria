import { describe, expect, it, vi } from 'vitest'
import { PASO } from '@/shared/dominio/orden-de-la-lista'
import {
  CategoriaInexistenteError,
  moverCategoria,
  type RepoOrdenDeLaLista,
} from './mover-categoria'

/** Tres categorías seguidas, como salen de la planilla. */
function catalogo() {
  const nombres = ['LIJAS', 'LIJAS', 'CINTAS', 'CINTAS', 'CINTAS', 'MECHAS']
  return nombres.map((subcategoria, i) => ({
    id: `p${i + 1}`,
    orden: (i + 1) * PASO,
    subcategoria,
  }))
}

function repo(todos = catalogo()) {
  const escritos: { id: string; orden: number }[][] = []
  const r: RepoOrdenDeLaLista = {
    todos: vi.fn(async () => [...todos]),
    reordenar: vi.fn(async (nuevos) => {
      escritos.push([...nuevos])
      return nuevos.length
    }),
  }
  return { repo: r, escritos, todos }
}

/** Cómo queda la lista, por categoría, después de escribir los cambios. */
function comoQueda(
  todos: ReturnType<typeof catalogo>,
  cambios: { id: string; orden: number }[],
): string[] {
  const nuevo = new Map(cambios.map((c) => [c.id, c.orden]))
  return [...todos]
    .map((a) => ({ ...a, orden: nuevo.get(a.id) ?? a.orden }))
    .sort((a, b) => a.orden - b.orden)
    .map((a) => a.subcategoria)
}

describe('mover una categoría de lugar', () => {
  it('la pone delante de la que se le indica', () => {
    const { repo: r, escritos, todos } = repo()

    return moverCategoria('MECHAS', 'CINTAS', { repo: r }).then(() => {
      expect(comoQueda(todos, escritos[0]!)).toEqual([
        'LIJAS',
        'LIJAS',
        'MECHAS',
        'CINTAS',
        'CINTAS',
        'CINTAS',
      ])
    })
  })

  it('la manda al final cuando no se le indica ninguna', async () => {
    const { repo: r, escritos, todos } = repo()

    await moverCategoria('LIJAS', null, { repo: r })

    expect(comoQueda(todos, escritos[0]!)).toEqual([
      'CINTAS',
      'CINTAS',
      'CINTAS',
      'MECHAS',
      'LIJAS',
      'LIJAS',
    ])
  })

  it('junta los tramos sueltos de la misma categoría', async () => {
    // La planilla repite el mismo nombre más abajo, así que una categoría
    // puede estar partida. Al moverla queda en un solo lugar, que es lo que
    // uno espera al mover algo.
    const partida = [
      { id: 'a', orden: 1000, subcategoria: 'LIJAS' },
      { id: 'b', orden: 2000, subcategoria: 'CINTAS' },
      { id: 'c', orden: 3000, subcategoria: 'LIJAS' },
      { id: 'd', orden: 4000, subcategoria: 'MECHAS' },
    ]
    const { repo: r, escritos } = repo(partida)

    await moverCategoria('LIJAS', 'MECHAS', { repo: r })

    expect(comoQueda(partida, escritos[0]!)).toEqual(['CINTAS', 'LIJAS', 'LIJAS', 'MECHAS'])
  })

  it('moverla donde ya está no escribe nada', async () => {
    const { repo: r } = repo()

    const afectados = await moverCategoria('LIJAS', 'CINTAS', { repo: r })

    expect(afectados).toBe(0)
    expect(r.reordenar).not.toHaveBeenCalled()
  })

  it('una categoría que no existe avisa, no mueve a medias', async () => {
    const { repo: r } = repo()

    await expect(moverCategoria('FANTASMA', 'CINTAS', { repo: r })).rejects.toThrow(
      CategoriaInexistenteError,
    )
    await expect(moverCategoria('LIJAS', 'FANTASMA', { repo: r })).rejects.toThrow(
      CategoriaInexistenteError,
    )
    expect(r.reordenar).not.toHaveBeenCalled()
  })
})

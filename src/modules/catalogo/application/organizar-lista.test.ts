import { describe, expect, it, vi } from 'vitest'
import {
  aQuienesAlcanza,
  organizarLista,
  type ArticuloUbicable,
  type RepoOrganizacion,
} from './organizar-lista'

/** Una sección de prueba: tres tornillos y tres arandelas, en ese orden. */
const SECCION: ArticuloUbicable[] = [
  { id: 'a', codigoInterno: '1', subcategoria: 'BULONERIA', subdivision: 'TORNILLOS' },
  { id: 'b', codigoInterno: '2', subcategoria: 'BULONERIA', subdivision: 'TORNILLOS' },
  { id: 'c', codigoInterno: '3', subcategoria: 'BULONERIA', subdivision: 'TORNILLOS' },
  { id: 'd', codigoInterno: '4', subcategoria: 'BULONERIA', subdivision: 'ARANDELAS' },
  { id: 'e', codigoInterno: '5', subcategoria: 'BULONERIA', subdivision: 'ARANDELAS' },
  { id: 'f', codigoInterno: '6', subcategoria: 'BULONERIA', subdivision: 'ARANDELAS' },
]

const ids = (xs: ArticuloUbicable[]) => xs.map((x) => x.id)

describe('a quiénes alcanza cada opción', () => {
  it('solo este, es solo este', () => {
    expect(ids(aQuienesAlcanza(SECCION, '4', 'UNO'))).toEqual(['d'])
  })

  it('desde acá se lleva todo lo que sigue hasta el final de la sección', () => {
    // Es la operación de correr dónde empieza una categoría: parado en el
    // primer artículo del rubro nuevo, todo lo que sigue se va con él.
    expect(ids(aQuienesAlcanza(SECCION, '4', 'DESDE_ACA'))).toEqual(['d', 'e', 'f'])
  })

  it('desde acá parado en el primero se lleva la sección entera', () => {
    expect(ids(aQuienesAlcanza(SECCION, '1', 'DESDE_ACA'))).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })

  it('la subcategoría se lleva a los suyos y a nadie más', () => {
    expect(ids(aQuienesAlcanza(SECCION, '5', 'SUBCATEGORIA'))).toEqual(['d', 'e', 'f'])
  })

  it('la categoría se lleva a todos', () => {
    expect(ids(aQuienesAlcanza(SECCION, '2', 'CATEGORIA'))).toHaveLength(6)
  })

  it('un código que no está en la sección no alcanza a nadie', () => {
    expect(aQuienesAlcanza(SECCION, '99', 'CATEGORIA')).toEqual([])
  })
})

function repo(deLaSeccion = SECCION) {
  const movidos: { ids: readonly string[]; categoria: string | null; sub: string | null }[] = []
  const r: RepoOrganizacion = {
    deLaSeccion: vi.fn(async () => [...deLaSeccion]),
    mover: vi.fn(async (ids, categoria, subcategoria) => {
      movidos.push({ ids, categoria, sub: subcategoria })
      return ids.length
    }),
  }
  return { repo: r, movidos }
}

describe('acomodar la lista a mano', () => {
  it('mueve los que corresponden y con el nombre nuevo', async () => {
    const { repo: r, movidos } = repo()

    const afectados = await organizarLista(
      { codigoInterno: '4', alcance: 'DESDE_ACA', categoria: 'ARANDELAS', subcategoria: null },
      { repo: r },
    )

    expect(afectados).toBe(3)
    expect(movidos[0]).toEqual({ ids: ['d', 'e', 'f'], categoria: 'ARANDELAS', sub: null })
  })

  it('crear una categoría es escribir un nombre que no existe', async () => {
    const { movidos, repo: r } = repo()

    await organizarLista(
      {
        codigoInterno: '1',
        alcance: 'SUBCATEGORIA',
        categoria: 'TORNILLOS',
        subcategoria: 'HIERRO',
      },
      { repo: r },
    )

    expect(movidos[0]?.categoria).toBe('TORNILLOS')
    expect(movidos[0]?.sub).toBe('HIERRO')
  })

  it('sacarlos de toda categoría es dejarla en nada', async () => {
    const { movidos, repo: r } = repo()

    await organizarLista(
      { codigoInterno: '1', alcance: 'CATEGORIA', categoria: null, subcategoria: null },
      { repo: r },
    )

    expect(movidos[0]?.categoria).toBeNull()
  })

  it('no escribe los que ya están donde se los quiere poner', async () => {
    // Escribirlos igual les subiría el `rev` y las otras dos PCs se bajarían
    // un delta que no cambia nada.
    const { repo: r } = repo()

    const afectados = await organizarLista(
      {
        codigoInterno: '1',
        alcance: 'SUBCATEGORIA',
        categoria: 'BULONERIA',
        subcategoria: 'TORNILLOS',
      },
      { repo: r },
    )

    expect(afectados).toBe(0)
    expect(r.mover).not.toHaveBeenCalled()
  })

  it('si el artículo no existe, avisa', async () => {
    const { repo: r } = repo([])

    await expect(
      organizarLista(
        { codigoInterno: '99', alcance: 'UNO', categoria: 'X', subcategoria: null },
        { repo: r },
      ),
    ).rejects.toThrow('99')
  })
})

import { describe, expect, it, vi } from 'vitest'
import {
  renombrarSubdivision,
  SubdivisionInexistenteError,
  type RepoSubdivisiones,
} from './renombrar-subdivision'

function repoCon(cuantos: number, afectados = cuantos): RepoSubdivisiones {
  return {
    contar: vi.fn(async () => cuantos),
    renombrar: vi.fn(async () => afectados),
  }
}

describe('renombrar una subsección', () => {
  it('cambia el nombre en todos sus artículos', async () => {
    const repo = repoCon(12)

    const resultado = await renombrarSubdivision(
      { subcategoria: 'TORNILLOS', anterior: '#1/8', nueva: '1/8' },
      { repo },
    )

    expect(resultado).toEqual({ afectados: 12, nueva: '1/8' })
    expect(repo.renombrar).toHaveBeenCalledWith('TORNILLOS', '#1/8', '1/8')
  })

  it('acota el cambio a la sección: el mismo calibre vive abajo de varias', async () => {
    // "1/8" está abajo de TORNILLOS y abajo de MECHAS. Renombrar el de
    // TORNILLOS no puede tocar el de MECHAS.
    const repo = repoCon(12)

    await renombrarSubdivision(
      { subcategoria: 'TORNILLOS', anterior: '1/8', nueva: 'UN OCTAVO' },
      { repo },
    )

    expect(repo.contar).toHaveBeenCalledWith('TORNILLOS', '1/8')
    expect(repo.renombrar).toHaveBeenCalledWith('TORNILLOS', '1/8', 'UN OCTAVO')
  })

  it('también funciona en los artículos que no tienen sección', async () => {
    const repo = repoCon(4)

    await renombrarSubdivision(
      { subcategoria: null, anterior: 'SUELTOS', nueva: 'VARIOS' },
      { repo },
    )

    expect(repo.renombrar).toHaveBeenCalledWith(null, 'SUELTOS', 'VARIOS')
  })

  it('si no existe, avisa en vez de no hacer nada en silencio', async () => {
    const repo = repoCon(0)

    await expect(
      renombrarSubdivision(
        { subcategoria: 'TORNILLOS', anterior: 'FANTASMA', nueva: 'OTRA' },
        { repo },
      ),
    ).rejects.toThrow(SubdivisionInexistenteError)

    expect(repo.renombrar).not.toHaveBeenCalled()
  })

  it('no escribe si el nombre no cambió', async () => {
    // Sin esto, abrir el lápiz y guardar sin tocar nada versionaría cientos
    // de filas y las otras dos PCs se bajarían un delta de la nada.
    const repo = repoCon(12)

    const resultado = await renombrarSubdivision(
      { subcategoria: 'TORNILLOS', anterior: '1/8', nueva: '1/8' },
      { repo },
    )

    expect(resultado.afectados).toBe(0)
    expect(repo.contar).not.toHaveBeenCalled()
    expect(repo.renombrar).not.toHaveBeenCalled()
  })

  it('fundir dos subsecciones devuelve el total que quedó', async () => {
    // "#1/8" tiene 12 y "1/8" ya tenía 9: renombrar funde las dos.
    const repo = repoCon(12, 12)

    const resultado = await renombrarSubdivision(
      { subcategoria: 'TORNILLOS', anterior: '#1/8', nueva: '1/8' },
      { repo },
    )

    expect(resultado.afectados).toBe(12)
  })
})

import { describe, expect, it } from 'vitest'
import { etiquetaDeVersion } from './puertos'

describe('la etiqueta de la versión del catálogo', () => {
  it('cambia con el rev y con la cantidad', () => {
    const base = etiquetaDeVersion({ rev: '100', total: 7340 }, true)
    expect(etiquetaDeVersion({ rev: '101', total: 7340 }, true)).not.toBe(base)
    expect(etiquetaDeVersion({ rev: '100', total: 7339 }, true)).not.toBe(base)
  })

  it('el catálogo con costos y el sin costos son respuestas distintas', () => {
    const version = { rev: '100', total: 7340 }
    expect(etiquetaDeVersion(version, true)).not.toBe(etiquetaDeVersion(version, false))
  })
})

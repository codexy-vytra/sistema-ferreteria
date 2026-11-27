import { describe, expect, it } from 'vitest'
import { cantidadQueEncabeza, comoSeLee, separarCantidad } from './precio-por-cantidad'

describe('separar la cantidad que el nombre trae pegada', () => {
  it('la lee escrita de todas las formas en que la planilla la escribe', () => {
    for (const [texto, cantidad] of [
      ['TARUGOS P/DURLOCK ESP. X 10 u.', 10],
      ['TARUGOS P/DURLOCK ESP. X 250 u.', 250],
      ['CLAVO VEYKA PARA CABLE CANAL X200U. 1046PV', 200],
      ['TUERCAS HEXAGONALES DE 4MM x10u', 10],
      ['T2 AGUJA C/EX. C/ARAND. X10 UN', 10],
      ['DISCO DIAMANTADO 7 CONTINUO (X6un.)', 6],
      ['MECHA P/ PORCELANATO / VIDRIO DE 6 x2 un', 2],
      ['MITOFIX 5 X 40 X 200U', 200],
    ] as const) {
      expect(separarCantidad(texto).cantidad, texto).toBe(cantidad)
    }
  })

  it('deja el nombre sin la cantidad', () => {
    expect(separarCantidad('TARUGOS P/DURLOCK ESP. X 10 u.').texto).toBe('TARUGOS P/DURLOCK ESP.')
    expect(separarCantidad('TUERCAS HEXAGONALES DE 4MM x10u').texto).toBe(
      'TUERCAS HEXAGONALES DE 4MM',
    )
  })

  it('no deja el paréntesis vacío', () => {
    expect(separarCantidad('DISCO DIAMANTADO 7 CONTINUO (X6un.)').texto).toBe(
      'DISCO DIAMANTADO 7 CONTINUO',
    )
  })

  it('no confunde una medida con una cantidad', () => {
    // En "TORNILLO 4 x 1/4" la "x" separa dos medidas. Hace falta la palabra
    // de unidad pegada al número para que sea una cantidad.
    for (const texto of ['TORNILLO 4 x 1/4', 'CAÑO 1/2 X 1/2', 'BANDAS 75 X 457', 'MITOFIX 5 X 40']) {
      expect(separarCantidad(texto).cantidad, texto).toBeNull()
    }
  })

  it('no se queda sin nombre: si la cantidad era todo, no la saca', () => {
    expect(separarCantidad('X 10 U.')).toEqual({ cantidad: null, texto: 'X 10 U.' })
  })

  it('aguanta el nulo', () => {
    expect(separarCantidad(null)).toEqual({ cantidad: null, texto: null })
  })

  it('también limpia la medida, donde la cantidad se coló', () => {
    // La medida se extrae del nombre, así que se llevó la cantidad con ella:
    // "5 x 40 x 200U" es la medida 5 x 40 y la cantidad 200.
    expect(separarCantidad('5 x 40 x 200U')).toEqual({ cantidad: 200, texto: '5 x 40' })
    expect(separarCantidad('4MM x 10u')).toEqual({ cantidad: 10, texto: '4MM' })
  })
})

describe('los renglones que le ponen precio al bloque de abajo', () => {
  it('los reconoce', () => {
    for (const [texto, cantidad] of [
      ['X 10 UNIDADES (LUCAS)', 10],
      ['PRECIO POR 200 UNIDADES', 200],
      ['PRECIO X 10U.', 10],
      ['X 10 UNIDADES', 10],
      ['PRECIO X 10unid. (SOLO ACTUALIZAR PRECIO DE CAJA)', 10],
      ['PRECIO X CAJA (FORMULA DE PRECIO X 200U)', 200],
    ] as const) {
      expect(cantidadQueEncabeza(texto), texto).toBe(cantidad)
    }
  })

  it('no toma por encabezado a un artículo que nombra mercadería', () => {
    for (const texto of [
      'TORNILLO 4 x 1/4',
      'TARUGOS P/DURLOCK ESP. X 10 u.',
      'ELECTRODOS PRECIO X KILO',
    ]) {
      expect(cantidadQueEncabeza(texto), texto).toBeNull()
    }
  })
})

describe('cómo se lee la cantidad al lado del precio', () => {
  it('va corta, que compite por el ancho', () => {
    expect(comoSeLee(200)).toBe('×200')
    expect(comoSeLee(10)).toBe('×10')
  })

  it('por unidad no se escribe nada', () => {
    expect(comoSeLee(1)).toBeNull()
    expect(comoSeLee(null)).toBeNull()
  })
})

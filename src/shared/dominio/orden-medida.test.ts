import { describe, expect, it } from 'vitest'
import {
  claveDeFamilia,
  compararParaLista,
  ordenarParaLista,
  valoresDeMedida,
  type ArticuloOrdenable,
} from './orden-medida'

function art(
  codigoInterno: string,
  nombre: string,
  medida: string | null = null,
  subcategoria: string | null = 'TORNILLOS',
  subdivision: string | null = null,
): ArticuloOrdenable {
  return { codigoInterno, nombre, medida, subcategoria, subdivision }
}

describe('leer los números de una medida', () => {
  it('entiende las fracciones, que son media ferretería', () => {
    expect(valoresDeMedida('1/2')).toEqual([0.5])
    expect(valoresDeMedida('3/4')).toEqual([0.75])
    expect(valoresDeMedida('5/32')).toEqual([0.15625])
  })

  it('entiende los números mixtos', () => {
    expect(valoresDeMedida('1 1/4')).toEqual([1.25])
    expect(valoresDeMedida('2 1/2')).toEqual([2.5])
  })

  it('entiende los decimales escritos con coma', () => {
    expect(valoresDeMedida('0,65')).toEqual([0.65])
  })

  it('devuelve las medidas compuestas en orden', () => {
    expect(valoresDeMedida('45 x 0,65')).toEqual([45, 0.65])
    expect(valoresDeMedida('20-25 MM')).toEqual([20, 25])
  })

  it('ignora las letras que acompañan', () => {
    expect(valoresDeMedida('10mts')).toEqual([10])
    expect(valoresDeMedida('4LT')).toEqual([4])
    expect(valoresDeMedida('N#14')).toEqual([14])
  })

  it('no se rompe sin medida', () => {
    expect(valoresDeMedida(null)).toEqual([])
    expect(valoresDeMedida('sin número')).toEqual([])
  })
})

describe('la familia de un artículo', () => {
  it('es el nombre sin los números, así las medidas de lo mismo se juntan', () => {
    expect(claveDeFamilia('TORNILLO BASTIDOR 5/32 X 2')).toBe(
      claveDeFamilia('TORNILLO BASTIDOR 1/4 X 3'),
    )
  })

  it('distingue artículos distintos', () => {
    expect(claveDeFamilia('TORNILLO BASTIDOR 1/2')).not.toBe(claveDeFamilia('ARANDELA PLANA 1/2'))
  })
})

describe('ordenar respetando el orden de la lista', () => {
  it('pone las medidas de menor a mayor dentro de un tramo del mismo artículo', () => {
    const tornillos = [
      art('10', 'TORNILLO BASTIDOR', '3/8'),
      art('11', 'TORNILLO BASTIDOR', '5/32'),
      art('12', 'TORNILLO BASTIDOR', '1/4'),
    ]

    expect(ordenarParaLista(tornillos).map((a) => a.medida)).toEqual(['5/32', '1/4', '3/8'])
  })

  it('NO reordena artículos distintos: el orden de la planilla manda', () => {
    // Ordenar la sección entera por nombre juntaría los dos CAÑO y movería el
    // TORNILLO al final. La planilla los puso así y así se quedan.
    const comoVienenEnLaLista = [
      art('1', 'CAÑO', '3/4'),
      art('2', 'TORNILLO', '1/2'),
      art('3', 'CAÑO', '1/2'),
    ]

    expect(ordenarParaLista(comoVienenEnLaLista).map((a) => a.codigoInterno)).toEqual([
      '1',
      '2',
      '3',
    ])
  })

  it('un tramo ordenado se queda donde estaba, no se mueve al principio', () => {
    const lista = [
      art('1', 'ARANDELA', '1/4'),
      art('2', 'TORNILLO', '3/4'),
      art('3', 'TORNILLO', '1/4'),
      art('4', 'BULON', '1/2'),
    ]

    // Solo se dan vuelta el 2 y el 3, que son el mismo artículo.
    expect(ordenarParaLista(lista).map((a) => a.codigoInterno)).toEqual(['1', '3', '2', '4'])
  })

  it('no junta dos tramos del mismo artículo que no están pegados', () => {
    // Si la planilla los separó, por algo fue.
    const lista = [
      art('1', 'CAÑO', '3/4'),
      art('2', 'CODO', '1/2'),
      art('3', 'CAÑO', '1/2'),
    ]

    expect(ordenarParaLista(lista).map((a) => a.codigoInterno)).toEqual(['1', '2', '3'])
  })

  it('corta el tramo cuando cambia la subdivisión', () => {
    // Dos calibres de tornillo con la misma medida de largo no son el mismo
    // artículo, por más que el nombre coincida.
    const lista = [
      art('1', 'TORNILLO', '1/2', 'TORNILLOS', '1/8'),
      art('2', 'TORNILLO', '3/8', 'TORNILLOS', '5/32'),
      art('3', 'TORNILLO', '1/4', 'TORNILLOS', '5/32'),
    ]

    expect(ordenarParaLista(lista).map((a) => a.codigoInterno)).toEqual(['1', '3', '2'])
  })

  it('manda al final del tramo lo que no tiene medida', () => {
    const items = [art('1', 'CAÑO', null), art('2', 'CAÑO', '1/2')]
    expect(ordenarParaLista(items).map((a) => a.codigoInterno)).toEqual(['2', '1'])
  })

  it('desempata por código para que la lista no baile entre una PC y otra', () => {
    const a = art('100', 'CAÑO', '1/2')
    const b = art('20', 'CAÑO', '1/2')
    expect(compararParaLista(a, b)).toBeGreaterThan(0)
    expect(compararParaLista(b, a)).toBeLessThan(0)
  })

  it('no modifica la lista que recibe', () => {
    const original = [art('2', 'B'), art('1', 'A')]
    ordenarParaLista(original)
    expect(original.map((a) => a.codigoInterno)).toEqual(['2', '1'])
  })
})

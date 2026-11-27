import { describe, expect, it } from 'vitest'
import { armarTextoDelPedido, descripcionParaPedido, type RenglonDelPedido } from './pedido'

function renglon(parcial: Partial<RenglonDelPedido> = {}): RenglonDelPedido {
  return {
    cantidad: '2',
    descripcion: 'TORNILLO BASTIDOR 1/4 X 3',
    codigosProveedor: ['024197'],
    marca: null,
    ...parcial,
  }
}

describe('la descripción que se le manda al proveedor', () => {
  it('agrega la marca cuando el nombre no la nombra', () => {
    const r = renglon({ descripcion: 'ANAFE DE 2 HORNALLAS', marca: 'Brogas' })
    expect(descripcionParaPedido(r)).toBe('ANAFE DE 2 HORNALLAS Brogas')
  })

  it('no la repite si ya está en el nombre, aunque esté en minúscula', () => {
    const r = renglon({ descripcion: 'ANAFE GAS BUTANO VALIJA brogas', marca: 'Brogas' })
    expect(descripcionParaPedido(r)).toBe('ANAFE GAS BUTANO VALIJA brogas')
  })

  it('tampoco la repite cuando difieren solo en los acentos', () => {
    const r = renglon({ descripcion: 'CAÑO EPOXI DISTRIPLUS', marca: 'Distriplús' })
    expect(descripcionParaPedido(r)).toBe('CAÑO EPOXI DISTRIPLUS')
  })

  it('deja el nombre tal cual si no hay marca', () => {
    expect(descripcionParaPedido(renglon({ marca: null }))).toBe('TORNILLO BASTIDOR 1/4 X 3')
  })
})

describe('el texto del pedido', () => {
  it('pone la cantidad, el artículo y el código separados por tabulación', () => {
    expect(armarTextoDelPedido([renglon()])).toBe('2\tTORNILLO BASTIDOR 1/4 X 3\t024197')
  })

  it('escribe un renglón por artículo', () => {
    const texto = armarTextoDelPedido([
      renglon({ cantidad: '2' }),
      renglon({ cantidad: '10', descripcion: 'ARANDELA PLANA 1/4', codigosProveedor: ['55010'] }),
    ])

    expect(texto.split('\n')).toHaveLength(2)
    expect(texto.split('\n')[1]).toBe('10\tARANDELA PLANA 1/4\t55010')
  })

  it('manda los dos códigos cuando hay dos: no sabemos cuál usa hoy', () => {
    const r = renglon({ codigosProveedor: ['024197', '175025'] })
    expect(armarTextoDelPedido([r])).toBe('2\tTORNILLO BASTIDOR 1/4 X 3\t024197 / 175025')
  })

  it('no deja una tabulación colgando cuando no hay código', () => {
    const r = renglon({ codigosProveedor: [] })
    expect(armarTextoDelPedido([r])).toBe('2\tTORNILLO BASTIDOR 1/4 X 3')
  })

  it('nunca manda el código interno de la ferretería: al proveedor no le dice nada', () => {
    const texto = armarTextoDelPedido([renglon({ codigosProveedor: ['024197'] })])
    expect(texto).not.toContain('3146')
  })

  it('un pedido vacío da texto vacío', () => {
    expect(armarTextoDelPedido([])).toBe('')
  })
})

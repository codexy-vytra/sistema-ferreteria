import { describe, expect, it } from 'vitest'
import { costoDelBulto } from './bulto'

describe('el costo de la bolsita', () => {
  it('veinte veces el de a diez, para una bolsa de 200', () => {
    expect(costoDelBulto('199.3600', 10, 200)).toBe('3987.2000')
  })

  it('diez veces, para una de 100', () => {
    expect(costoDelBulto('256.4100', 10, 100)).toBe('2564.1000')
  })

  it('redondea una sola vez, al final', () => {
    // 33,3333 x 20 = 666,666; si se redondeara el de a diez primero daría
    // 666,66 y el ticket no cerraría contra el precio de venta.
    expect(costoDelBulto('33.3333', 10, 200)).toBe('666.6660')
  })

  it('sin costo no hay nada que calcular', () => {
    expect(costoDelBulto(null, 10, 200)).toBeNull()
  })

  it('sin bolsita tampoco', () => {
    expect(costoDelBulto('100', 10, null)).toBeNull()
  })

  it('ni sin saber de a cuántas se vende', () => {
    expect(costoDelBulto('100', null, 200)).toBeNull()
  })

  it('una bolsita del mismo tamaño que la venta no es otra cosa', () => {
    expect(costoDelBulto('100', 10, 10)).toBeNull()
  })

  it('un costo en cero no da una bolsita en cero', () => {
    // Mostrar "$ 0,00" se lee como un precio y no lo es: es un dato que falta.
    expect(costoDelBulto('0', 10, 200)).toBeNull()
  })

  it('tamaños absurdos no se calculan', () => {
    expect(costoDelBulto('100', 0, 200)).toBeNull()
    expect(costoDelBulto('100', 10, -5)).toBeNull()
  })
})

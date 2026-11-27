import { describe, expect, it } from 'vitest'
import { Dinero } from '@/shared/dominio/dinero'
import { margenQueExplica, preciosDesdeElMargen, RECARGO_DE_LISTA } from './desde-el-margen'

describe('los precios que salen del costo y el margen', () => {
  it('la cuenta de la planilla', () => {
    // El MITOFIX 2,5 x 16: costo 125, margen 80 -> contado 225.
    const { precioEfectivo, precioLista } = preciosDesdeElMargen(Dinero.desde('125.00'), 80)

    expect(precioEfectivo.aString()).toBe('225.00')
    expect(precioLista.aString()).toBe('252.00')
  })

  it('el de lista es un 12% sobre el de contado', () => {
    expect(RECARGO_DE_LISTA).toBe('1.12')
    const { precioEfectivo, precioLista } = preciosDesdeElMargen(Dinero.desde('1000'), 100)
    expect(precioEfectivo.aString()).toBe('2000.00')
    expect(precioLista.aString()).toBe('2240.00')
  })

  it('aguanta un margen con decimales', () => {
    const { precioEfectivo } = preciosDesdeElMargen(Dinero.desde('100'), 81.5)
    expect(precioEfectivo.aString()).toBe('181.50')
  })

  it('margen cero es vender al costo', () => {
    const { precioEfectivo } = preciosDesdeElMargen(Dinero.desde('742.35'), 0)
    expect(precioEfectivo.aString()).toBe('742.35')
  })

  it('no pierde centavos: el costo entra con cuatro decimales', () => {
    // La bulonería unitaria cuesta del orden de $0,0375.
    const { precioEfectivo } = preciosDesdeElMargen(Dinero.desde('0.0375'), 100)
    expect(precioEfectivo.aString()).toBe('0.08')
  })
})

describe('el margen que explica un precio', () => {
  it('lo deduce del costo y el precio', () => {
    expect(margenQueExplica(Dinero.desde('125'), Dinero.desde('225'))).toBe(80)
  })

  it('lo escribe como lo escribiría una persona', () => {
    // Deducirlo arrastra el redondeo del precio: 300 vuelve como 299,9938.
    expect(margenQueExplica(Dinero.desde('25.0005'), Dinero.desde('100.00'))).toBe(300)
  })

  it('conserva el decimal cuando de verdad lo tiene', () => {
    expect(margenQueExplica(Dinero.desde('100'), Dinero.desde('181.50'))).toBe(81.5)
  })

  it('sin costo no hay margen', () => {
    expect(margenQueExplica(Dinero.cero(), Dinero.desde('100'))).toBeNull()
  })

  it('más de mil por ciento no es un margen, es un costo mal cargado', () => {
    expect(margenQueExplica(Dinero.desde('0.01'), Dinero.desde('100'))).toBeNull()
  })

  it('un precio por debajo del costo tampoco', () => {
    expect(margenQueExplica(Dinero.desde('5356'), Dinero.desde('4098.43'))).toBeNull()
  })
})

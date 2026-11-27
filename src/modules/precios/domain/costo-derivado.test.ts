import { describe, expect, it } from 'vitest'
import { Dinero } from '@/shared/dominio/dinero'
import {
  costoDesdeLaMedidaCerrada,
  explicarDivisor,
  motivoParaNoDerivar,
  preciosConElCostoNuevo,
} from './costo-derivado'

describe('el costo que sale de la medida cerrada', () => {
  it('el taco por unidad es la bolsa de 500 dividida por 500', () => {
    expect(costoDesdeLaMedidaCerrada(Dinero.desde('17234.64'), '500').aStringCosto()).toBe(
      '34.4693',
    )
  })

  it('el tornillo por 10 es la caja de 200 dividida por 20', () => {
    expect(costoDesdeLaMedidaCerrada(Dinero.desde('2819.1'), '20').aStringCosto()).toBe('140.9550')
  })

  it('el divisor puede no ser entero: el caño de 3,2 metros por metro', () => {
    expect(costoDesdeLaMedidaCerrada(Dinero.desde('10000'), '3.2').aStringCosto()).toBe('3125.0000')
  })

  it('se redondea una sola vez, al final', () => {
    // 1 / 3 = 0,33333...: con cuatro decimales, 0,3333. Si se redondeara el
    // costo de la bolsa antes de dividir, la bulonería por unidad perdería
    // los centavos.
    expect(costoDesdeLaMedidaCerrada(Dinero.desde('1'), '3').aStringCosto()).toBe('0.3333')
  })
})

describe('el precio del derivado cuando cambia su costo', () => {
  const articulo = {
    costo: Dinero.desde('449.65'),
    precioLista: Dinero.desde('1523.41'),
    precioEfectivo: Dinero.desde('1360.19'),
  }

  it('mantiene su ganancia: el precio sube lo mismo que el costo', () => {
    const nuevo = preciosConElCostoNuevo(articulo, Dinero.desde('494.615'))
    // El costo subió un 10%: el precio también.
    expect(nuevo.precioEfectivo.aString()).toBe('1496.21')
    expect(nuevo.precioLista.aString()).toBe('1675.75')
  })

  it('con el mismo costo, el mismo precio', () => {
    const nuevo = preciosConElCostoNuevo(articulo, Dinero.desde('449.65'))
    expect(nuevo.precioEfectivo.aString()).toBe('1360.19')
  })

  it('sin costo anterior no hay proporción: el precio queda para revisar', () => {
    const sinCosto = { ...articulo, costo: Dinero.cero() }
    const nuevo = preciosConElCostoNuevo(sinCosto, Dinero.desde('100'))
    expect(nuevo.costo.aString()).toBe('100.00')
    expect(nuevo.precioEfectivo.aString()).toBe('1360.19')
  })
})

describe('qué impide sacar el costo de otro', () => {
  const bien = {
    divisor: '20',
    esElMismo: false,
    laMedidaCerradaEsDerivada: false,
    tieneDerivados: false,
  }

  it('lo normal se puede', () => {
    expect(motivoParaNoDerivar(bien)).toBeNull()
    expect(motivoParaNoDerivar({ ...bien, divisor: '2,5' })).toBeNull()
  })

  it('el divisor tiene que dividir', () => {
    expect(motivoParaNoDerivar({ ...bien, divisor: '0' })).toMatch(/mayor que cero/)
    expect(motivoParaNoDerivar({ ...bien, divisor: 'veinte' })).toMatch(/número/)
  })

  it('sin cadenas: la medida cerrada no saca su costo de otro', () => {
    expect(motivoParaNoDerivar({ ...bien, laMedidaCerradaEsDerivada: true })).toMatch(/origen/)
    expect(motivoParaNoDerivar({ ...bien, tieneDerivados: true })).toMatch(/Otros artículos/)
  })

  it('nadie saca el costo de sí mismo', () => {
    expect(motivoParaNoDerivar({ ...bien, esElMismo: true })).toMatch(/sí mismo/)
  })
})

describe('cómo se explica', () => {
  it('el divisor con coma, como se escribe acá', () => {
    expect(explicarDivisor('20')).toBe('÷ 20')
    expect(explicarDivisor('2.5')).toBe('÷ 2,5')
  })
})

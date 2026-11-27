import { describe, expect, it } from 'vitest'
import { Dinero } from '@/shared/dominio/dinero'
import {
  calcularDesdeCosto,
  calcularEfectivo,
  DESCUENTO_EFECTIVO_SEGUN_PLANILLA,
  type ParametrosRegla,
} from './calculadora'

const reglaBase: ParametrosRegla = {
  markupPct: '0',
  ivaPct: '0',
  descuentoEfectivoPct: '0',
  recargoFijo: '0',
  modoRedondeo: 'SIN_REDONDEO',
  pasoRedondeoLista: '1',
  pasoRedondeoEfectivo: '1',
}

const regla = (cambios: Partial<ParametrosRegla>): ParametrosRegla => ({
  ...reglaBase,
  ...cambios,
})

describe('calcularEfectivo', () => {
  it('aplica el descuento sobre el precio de lista', () => {
    const { precioEfectivo } = calcularEfectivo(
      Dinero.desde('1000'),
      regla({ descuentoEfectivoPct: '0.10' }),
    )
    expect(precioEfectivo.aString()).toBe('900.00')
  })

  it('sin descuento, el efectivo es igual al de lista', () => {
    const { precioEfectivo } = calcularEfectivo(Dinero.desde('1234.56'), reglaBase)
    expect(precioEfectivo.aString()).toBe('1234.56')
  })

  it('redondea al paso configurado', () => {
    const { precioEfectivo } = calcularEfectivo(
      Dinero.desde('1000'),
      regla({
        descuentoEfectivoPct: '0.10',
        modoRedondeo: 'MAS_CERCANO',
        pasoRedondeoEfectivo: '50',
      }),
    )
    expect(precioEfectivo.aString()).toBe('900.00')
  })

  it('deja traza de cada paso', () => {
    const { trazas } = calcularEfectivo(
      Dinero.desde('1000'),
      regla({ descuentoEfectivoPct: '0.10' }),
    )
    expect(trazas.join(' | ')).toContain('− 10% = 900.00')
    expect(trazas.at(-1)).toBe('PRECIO EN EFECTIVO 900.00')
  })

  describe('el descuento que reproduce la planilla', () => {
    // La relación verificada sobre las 7.288 filas con ambos precios es
    // lista = efectivo × 1,12. Acá se comprueba el camino inverso.
    const conPlanilla = regla({
      descuentoEfectivoPct: DESCUENTO_EFECTIVO_SEGUN_PLANILLA,
    })

    const casosReales: Array<[string, string]> = [
      // [precio de lista en la planilla, precio de contado en la planilla]
      ['103080.4258', '92036.09'],
      ['130210.3047', '116259.20'],
      ['76428.80', '68240.00'],
      ['19770.83136', '17652.53'],
      ['542.08', '484.00'],
    ]

    it.each(casosReales)('de lista %s saca el contado %s', (lista, contadoEsperado) => {
      const { precioEfectivo } = calcularEfectivo(Dinero.desde(lista), conPlanilla)
      expect(precioEfectivo.aString()).toBe(Dinero.desde(contadoEsperado).aString())
    })

    it('NO es lo mismo que un 10% redondo', () => {
      const lista = Dinero.desde('100000')
      const planilla = calcularEfectivo(lista, conPlanilla).precioEfectivo
      const diezRedondo = calcularEfectivo(
        lista,
        regla({ descuentoEfectivoPct: '0.10' }),
      ).precioEfectivo

      expect(planilla.aString()).toBe('89285.71')
      expect(diezRedondo.aString()).toBe('90000.00')
      // Unos $714 de diferencia: por eso el valor exacto está como constante.
      expect(diezRedondo.restar(planilla).aString()).toBe('714.29')
    })
  })
})

describe('calcularDesdeCosto', () => {
  it('encadena IVA, markup y descuento como el día que llegue una lista de proveedor', () => {
    const r = calcularDesdeCosto(
      Dinero.desde('1000'),
      regla({
        ivaPct: '0.21',
        markupPct: '0.45',
        descuentoEfectivoPct: '0.10',
      }),
    )
    // 1000 → +21% = 1210 → +45% = 1754,50 → −10% = 1579,05
    expect(r.precioLista.aString()).toBe('1754.50')
    expect(r.precioEfectivo.aString()).toBe('1579.05')
  })

  it('sin IVA ni markup, el precio de lista es el costo', () => {
    const r = calcularDesdeCosto(Dinero.desde('500'), reglaBase)
    expect(r.precioLista.aString()).toBe('500.00')
  })

  it('suma el recargo fijo después del markup', () => {
    const r = calcularDesdeCosto(
      Dinero.desde('1000'),
      regla({ markupPct: '0.50', recargoFijo: '250' }),
    )
    expect(r.precioLista.aString()).toBe('1750.00')
  })

  it('aplica el redondeo comercial al precio de lista', () => {
    const r = calcularDesdeCosto(
      Dinero.desde('1000'),
      regla({
        markupPct: '0.45',
        modoRedondeo: 'MAS_CERCANO',
        pasoRedondeoLista: '10',
      }),
    )
    expect(r.precioLista.aString()).toBe('1450.00')
  })

  it('la traza explica el precio sin leer código', () => {
    const r = calcularDesdeCosto(
      Dinero.desde('1000'),
      regla({
        ivaPct: '0.21',
        markupPct: '0.45',
        descuentoEfectivoPct: '0.10',
      }),
    )
    expect(r.trazas).toEqual([
      'costo 1000.0000',
      '+ IVA 21% = 1210.00',
      '+ markup 45% = 1754.50',
      'PRECIO DE LISTA 1754.50',
      'lista 1754.50 − 10% = 1579.05',
      'PRECIO EN EFECTIVO 1579.05',
    ])
  })

  it('un costo de bulonería no se pierde en el camino', () => {
    const r = calcularDesdeCosto(Dinero.desde('0.0375'), regla({ markupPct: '1' }))
    expect(r.precioLista.aString()).toBe('0.08')
  })
})

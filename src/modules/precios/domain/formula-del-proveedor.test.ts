import { describe, expect, it } from 'vitest'
import { Dinero } from '@/shared/dominio/dinero'
import { preciosDesdeElMargen } from './desde-el-margen'
import {
  costoDesdeLaFactura,
  detalleDeLaFormula,
  explicarFormula,
  facturaDesdeElCosto,
  factorDeLaFormula,
  motivoParaNoGuardarFormula,
  SIN_FORMULA,
} from './formula-del-proveedor'

const IVA21 = { descuentoPct: null, ivaPct: '21' }
const VALLE = { descuentoPct: '50', ivaPct: '21' }

describe('el factor de la fórmula', () => {
  it('sin fórmula el costo se carga tal cual', () => {
    expect(factorDeLaFormula(SIN_FORMULA).toString()).toBe('1')
  })

  it('solo IVA', () => {
    expect(factorDeLaFormula(IVA21).toString()).toBe('1.21')
  })

  it('Valle: la mitad y después el IVA da 0,605', () => {
    // Es el número que la ferretería usa hoy a mano. Si esta cuenta cambia,
    // cambian 1.279 artículos de golpe.
    expect(factorDeLaFormula(VALLE).toString()).toBe('0.605')
  })

  it('Herracor: 5% de descuento más IVA', () => {
    expect(factorDeLaFormula({ descuentoPct: '5', ivaPct: '21' }).toString()).toBe('1.1495')
  })

  it('se lee como la cuenta que se hace a mano', () => {
    // Con la variable adelante, no "IVA 21%": es la multiplicación que el
    // dueño viene haciendo hace años y la reconoce escrita así.
    expect(explicarFormula({ descuentoPct: null, ivaPct: '21' })).toBe('costo × 1,21')
    expect(explicarFormula(VALLE)).toBe('costo × 0,605')
  })

  it('sin fórmula el costo es el costo', () => {
    expect(explicarFormula(SIN_FORMULA)).toBe('costo')
  })

  it('el detalle cuenta de dónde sale el número', () => {
    // El 0,605 solo no se entiende; con esto al lado, sí.
    expect(detalleDeLaFormula(VALLE)).toBe('50% de descuento + IVA 21%')
    expect(detalleDeLaFormula({ descuentoPct: null, ivaPct: '21' })).toBe('IVA 21%')
    expect(detalleDeLaFormula(SIN_FORMULA)).toBe('')
  })
})

describe('el costo que sale de la factura', () => {
  it('le suma el IVA', () => {
    expect(costoDesdeLaFactura(Dinero.desde('10383.84'), IVA21).aStringCosto()).toBe('12564.4464')
  })

  it('sin fórmula no toca nada', () => {
    expect(costoDesdeLaFactura(Dinero.desde('42650'), SIN_FORMULA).aStringCosto()).toBe(
      '42650.0000',
    )
  })

  it('el dólar se aplica antes que el descuento y el IVA', () => {
    // Ferranova factura en dólares: 4,19 a 1.550 son 6.494,50, y con IVA 7.858,34.
    const costo = costoDesdeLaFactura(Dinero.desde('4.19'), IVA21, '1550')
    expect(costo.aStringCosto()).toBe('7858.3450')
  })

  it('reproduce el anafe de la planilla de punta a punta', () => {
    // Fila 10 de la hoja: anafe de una hornalla, costo 46.098,72, margen 65
    // en la columna D, precio de contado 92.036,09448. Esos 92 mil NO son
    // 46.098,72 × 1,65 --eso daría 76.062,89--: son × 1,21 × 1,65. O sea
    // que en esta fila el costo cargado es el de FACTURA y el IVA está
    // multiplicado aparte, que es justamente lo que la fórmula formaliza.
    const costo = costoDesdeLaFactura(Dinero.desde('46098.72'), IVA21)
    const { precioEfectivo } = preciosDesdeElMargen(costo, 65)

    expect(costo.aStringCosto()).toBe('55779.4512')
    expect(precioEfectivo.aString()).toBe('92036.09')
  })

  it('y la fila de al lado, que NO lleva IVA aparte', () => {
    // Fila 16, mismo rubro: costo 42.650, margen 60, contado 68.240. Acá
    // 42.650 × 1,60 da justo, sin 1,21. Las dos filas conviven en la misma
    // planilla; la fórmula del proveedor es la que decide cuál de las dos
    // cuentas corresponde, y por eso hay que cargarla proveedor por
    // proveedor antes de recalcular nada.
    const costo = costoDesdeLaFactura(Dinero.desde('42650'), SIN_FORMULA)
    const { precioEfectivo } = preciosDesdeElMargen(costo, 60)

    expect(precioEfectivo.aString()).toBe('68240.00')
  })
})

describe('la cuenta al revés', () => {
  it('vuelve al precio de factura', () => {
    expect(facturaDesdeElCosto(Dinero.desde('12564.4464'), IVA21).aStringCosto()).toBe('10383.8400')
  })

  it('ida y vuelta por Valle deja el costo donde estaba', () => {
    const original = Dinero.desde('7865.50')
    const vuelta = costoDesdeLaFactura(facturaDesdeElCosto(original, VALLE), VALLE)
    expect(vuelta.aStringCosto()).toBe(original.aStringCosto())
  })

  it('sin fórmula la factura es el costo', () => {
    expect(facturaDesdeElCosto(Dinero.desde('742.3500'), SIN_FORMULA).aStringCosto()).toBe(
      '742.3500',
    )
  })
})

describe('qué fórmulas no se guardan', () => {
  it('la vacía está bien: es el proveedor que factura tal cual', () => {
    expect(motivoParaNoGuardarFormula(SIN_FORMULA)).toBeNull()
  })

  it('un IVA de 21 está bien', () => {
    expect(motivoParaNoGuardarFormula(IVA21)).toBeNull()
  })

  it('no acepta letras', () => {
    expect(motivoParaNoGuardarFormula({ descuentoPct: 'diez', ivaPct: null })).toBe(
      'El descuento tiene que ser un número.',
    )
  })

  it('no acepta negativos', () => {
    expect(motivoParaNoGuardarFormula({ descuentoPct: null, ivaPct: '-21' })).toBe(
      'El IVA no puede ser negativo.',
    )
  })

  it('un descuento del 95% es un error de tipeo', () => {
    expect(motivoParaNoGuardarFormula({ descuentoPct: '95', ivaPct: null })).toBe(
      'Un descuento de más de 90% no parece real.',
    )
  })

  it('un IVA del 121% es haber escrito el factor en vez del porcentaje', () => {
    expect(motivoParaNoGuardarFormula({ descuentoPct: null, ivaPct: '121' })).toBe(
      'Un IVA de más de 50% no parece real.',
    )
  })
})

import { describe, expect, it } from 'vitest'
import { Dinero } from '@/shared/dominio/dinero'
import {
  AUMENTO_MAXIMO,
  aumentar,
  aumentarOtroPrecio,
  motivoParaNoAumentar,
} from './aumento-de-proveedor'

function articulo(costo: string, lista: string, efectivo: string, margen: string | null) {
  return {
    costo: Dinero.desde(costo),
    precioLista: Dinero.desde(lista),
    precioEfectivo: Dinero.desde(efectivo),
    margenPct: margen,
  }
}

describe('el aumento que avisa un proveedor', () => {
  it('sube el costo en el porcentaje', () => {
    const r = aumentar(articulo('1000.00', '1500.00', '1340.00', '34'), '10')
    expect(r.costo.aString()).toBe('1100.00')
  })

  it('recalcula el precio desde el margen, no lo sube parejo', () => {
    // Con 34% de margen y el costo en 1.100, el efectivo son 1.474 y el de
    // lista un 12% más. Subir el precio "un 10%" daría otro número y, peor,
    // dejaría el margen diciendo algo que ya no es cierto.
    const r = aumentar(articulo('1000.00', '1500.00', '1340.00', '34'), '10')
    expect(r.precioEfectivo.aString()).toBe('1474.00')
    expect(r.precioLista.aString()).toBe('1650.88')
    expect(r.desdeElMargen).toBe(true)
  })

  it('al que no tiene margen le arrastra el mismo porcentaje', () => {
    // Dejarlo sin tocar sería venderlo al precio viejo con el costo nuevo.
    const r = aumentar(articulo('1000.00', '1500.00', '1340.00', null), '10')
    expect(r.costo.aString()).toBe('1100.00')
    expect(r.precioLista.aString()).toBe('1650.00')
    expect(r.precioEfectivo.aString()).toBe('1474.00')
    expect(r.desdeElMargen).toBe(false)
  })

  it('aguanta un porcentaje con decimales', () => {
    const r = aumentar(articulo('1000.00', '1500.00', '1340.00', null), '7.5')
    expect(r.costo.aString()).toBe('1075.00')
  })

  it('no pierde precisión con un margen de un decimal', () => {
    // 81,5% dividido por cien es 0,815: con `Dinero` se volvería 0,82 y
    // este precio saldría 1.820,18 en vez de 1.815,18.
    const r = aumentar(articulo('1000.0000', '0.00', '0.00', '81.5'), '0.01')
    expect(r.precioEfectivo.aString()).toBe('1815.18')
  })

  it('el costo conserva sus cuatro decimales', () => {
    // La bulonería unitaria cuesta del orden de $0,0375.
    const r = aumentar(articulo('0.0375', '0.10', '0.09', null), '10')
    expect(r.costo.aStringCosto()).toBe('0.0413')
  })
})

describe('cuándo no se puede cargar un aumento', () => {
  it('pide el porcentaje', () => {
    expect(motivoParaNoAumentar('')).toMatch(/Escribí/)
    expect(motivoParaNoAumentar('   ')).toMatch(/Escribí/)
  })

  it('no acepta cualquier cosa', () => {
    expect(motivoParaNoAumentar('diez')).toMatch(/número/)
    expect(motivoParaNoAumentar('10%')).toMatch(/número/)
  })

  it('acepta la coma, que es como se tipea acá', () => {
    expect(motivoParaNoAumentar('7,5')).toBeNull()
    expect(motivoParaNoAumentar('10')).toBeNull()
  })

  it('no acepta cero ni negativos', () => {
    expect(motivoParaNoAumentar('0')).toMatch(/mayor que cero/)
    expect(motivoParaNoAumentar('-5')).toMatch(/número/)
  })

  it('frena los que son un cero de más', () => {
    // "100" en vez de "10" duplica el catálogo de un proveedor.
    expect(motivoParaNoAumentar(String(AUMENTO_MAXIMO + 1))).toMatch(/revisá/)
    expect(motivoParaNoAumentar(String(AUMENTO_MAXIMO))).toBeNull()
  })
})

describe('los precios a otras cantidades', () => {
  it('suben el mismo porcentaje que el artículo', () => {
    const caja = aumentarOtroPrecio(
      {
        costo: Dinero.desde('2819.1'),
        precioLista: Dinero.desde('6876.80'),
        precioEfectivo: Dinero.desde('6140.00'),
      },
      '10',
    )
    expect(caja.costo?.aStringCosto()).toBe('3101.0100')
    expect(caja.precioEfectivo.aString()).toBe('6754.00')
    expect(caja.precioLista.aString()).toBe('7564.48')
  })

  it('sin costo, siguen sin costo: no se inventa uno', () => {
    const kilo = aumentarOtroPrecio(
      { costo: null, precioLista: Dinero.desde('100'), precioEfectivo: Dinero.desde('90') },
      '5',
    )
    expect(kilo.costo).toBeNull()
    expect(kilo.precioEfectivo.aString()).toBe('94.50')
  })
})

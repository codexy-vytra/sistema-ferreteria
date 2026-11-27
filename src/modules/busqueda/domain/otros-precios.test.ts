import { describe, expect, it } from 'vitest'
import { detalleDelOtroPrecio, etiquetaDelOtroPrecio, ordenarOtrosPrecios } from './otros-precios'

const precio = (
  cantidad: number,
  unidad: 'UN' | 'KG',
  presentacion: string | null = null,
  nota: string | null = null,
) => ({ cantidad, unidad, presentacion, nota })

describe('cómo se nombra cada precio', () => {
  it('la caja se llama caja, no ×200', () => {
    expect(etiquetaDelOtroPrecio(precio(200, 'UN', 'caja'))).toBe('por caja')
    expect(detalleDelOtroPrecio(precio(200, 'UN', 'caja'))).toBe('×200')
  })

  it('sin nombre, la cantidad es el nombre', () => {
    expect(etiquetaDelOtroPrecio(precio(100, 'UN'))).toBe('por 100')
    expect(detalleDelOtroPrecio(precio(100, 'UN'))).toBeNull()
  })

  it('lo que se pesa se dice como se dice', () => {
    expect(etiquetaDelOtroPrecio(precio(1, 'KG'))).toBe('por kg')
    expect(etiquetaDelOtroPrecio(precio(0.5, 'KG'))).toBe('por ½ kg')
    expect(etiquetaDelOtroPrecio(precio(2.5, 'KG'))).toBe('por 2,5 kg')
  })

  it('los miles con punto, como se escriben acá', () => {
    expect(etiquetaDelOtroPrecio(precio(1000, 'UN'))).toBe('por 1.000')
  })

  it('la nota del kilo va al costado', () => {
    expect(detalleDelOtroPrecio(precio(1, 'KG', null, '≈ 1.800 u'))).toBe('≈ 1.800 u')
  })
})

describe('en qué orden van', () => {
  it('primero lo que se cuenta, de menor a mayor, y al final lo que se pesa', () => {
    const ordenados = ordenarOtrosPrecios([
      precio(1, 'KG'),
      precio(200, 'UN', 'caja'),
      precio(100, 'UN'),
      precio(0.5, 'KG'),
    ])
    expect(ordenados.map((p) => etiquetaDelOtroPrecio(p))).toEqual([
      'por 100',
      'por caja',
      'por ½ kg',
      'por kg',
    ])
  })
})

import { describe, expect, it } from 'vitest'
import { explicarDeDondeSaleElCosto } from './costo-que-sale'

const nombres = new Map([['551', 'TACO DE NYLON SX 8 x 500']])
const nombreDe = (codigo: string) => nombres.get(codigo)

describe('de dónde sale el costo, en palabras', () => {
  it('de otro artículo: su código y su nombre, y por cuánto se divide', () => {
    const taco = {
      costoSaleDe: { codigo: '551', cantidadId: null, divisor: '500' },
      otrosPrecios: [],
    }
    expect(explicarDeDondeSaleElCosto(taco, nombreDe)).toBe('551 TACO DE NYLON SX 8 x 500 ÷ 500')
  })

  it('de su propia caja', () => {
    const tornillo = {
      costoSaleDe: { codigo: null, cantidadId: 'caja1', divisor: '20' },
      otrosPrecios: [
        {
          id: 'caja1',
          cantidad: 200,
          unidad: 'UN' as const,
          presentacion: 'caja',
          nota: null,
          precioLista: '1',
          precioEfectivo: '1',
          costo: '1',
        },
      ],
    }
    expect(explicarDeDondeSaleElCosto(tornillo, nombreDe)).toBe('su caja ×200 ÷ 20')
  })

  it('el divisor con coma: el caño de 3,2 metros', () => {
    const cano = {
      costoSaleDe: { codigo: '9', cantidadId: null, divisor: '3.2' },
      otrosPrecios: [],
    }
    expect(explicarDeDondeSaleElCosto(cano, nombreDe)).toBe('9 ÷ 3,2')
  })

  it('un costo que se carga a mano no sale de ningún lado', () => {
    expect(explicarDeDondeSaleElCosto({ costoSaleDe: null, otrosPrecios: [] }, nombreDe)).toBeNull()
  })
})

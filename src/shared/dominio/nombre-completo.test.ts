import { describe, expect, it } from 'vitest'
import { nombreCompleto } from './nombre-completo'

describe('el nombre con la medida y la marca pegadas', () => {
  it('los pone en el orden en que se pide en el mostrador', () => {
    expect(nombreCompleto('DISCO CADENA MOTOSIERRA', '4 1/2', 'Doble A')).toBe(
      'DISCO CADENA MOTOSIERRA 4 1/2 Doble A',
    )
  })

  it('no repite lo que el nombre ya dice', () => {
    // "CAÑO PVC 1/2" con medida "1/2" no es "CAÑO PVC 1/2 1/2".
    expect(nombreCompleto('CAÑO PVC 1/2', '1/2', null)).toBe('CAÑO PVC 1/2')
    expect(nombreCompleto('MECHA BOSCH 6MM', '6MM', 'Bosch')).toBe('MECHA BOSCH 6MM')
  })

  it('compara sin acentos ni mayúsculas, que es como la planilla los mezcla', () => {
    expect(nombreCompleto('LLAVE STANLEY', null, 'stanley')).toBe('LLAVE STANLEY')
  })

  it('aguanta que falte la medida, la marca o las dos', () => {
    expect(nombreCompleto('MARTILLO', null, null)).toBe('MARTILLO')
    expect(nombreCompleto('MARTILLO', '500 GR', null)).toBe('MARTILLO 500 GR')
    expect(nombreCompleto('MARTILLO', null, 'Gerardi')).toBe('MARTILLO Gerardi')
  })

  it('no deja espacios de más', () => {
    expect(nombreCompleto('  TORNILLO  ', '  6 x 1  ', '  ')).toBe('TORNILLO 6 x 1')
  })

  it('la medida que recién se agrega también tapa a la marca', () => {
    // Si la marca ya quedó dentro de lo que se viene armando, no se repite.
    expect(nombreCompleto('CINTA', 'AA 18', 'AA')).toBe('CINTA AA 18')
  })
})

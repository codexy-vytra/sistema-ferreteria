import { describe, expect, it } from 'vitest'
import { colorDelProducto, colorMasParecido, colorPorNombre } from './color-del-producto'

describe('el color que el producto dice tener', () => {
  it('lo reconoce en masculino, femenino y plural', () => {
    for (const nombre of ['CINTA AZUL', 'CINTAS AZULES', 'TACO ROJO', 'LIJA ROJA', 'TAPAS BLANCAS']) {
      expect(colorDelProducto(nombre), nombre).not.toBeNull()
    }
  })

  it('devuelve el nombre y el color para la pantalla', () => {
    expect(colorDelProducto('CINTA PAPEL AA AZUL')).toEqual({ nombre: 'azul', css: '#2563eb' })
  })

  it('el que manda es el primero de la tabla, no el del texto', () => {
    // "CAÑO BLANCO C/ TAPA NEGRA" es un caño blanco con una tapa negra: el
    // color del artículo es el blanco.
    expect(colorDelProducto('CAÑO BLANCO C/ TAPA NEGRA')?.nombre).toBe('blanco')
  })

  it('reconoce los acabados, que distinguen dos versiones del mismo herraje', () => {
    expect(colorDelProducto('BISAGRA BRONCEADA')?.nombre).toBe('bronce')
    expect(colorDelProducto('MANIJA CROMADA')?.nombre).toBe('cromado')
  })

  it('no se cuelga de una palabra que contiene el color sin serlo', () => {
    // La palabra entera o nada: si no, "ROSARIO" sería rosa y "VERDEO" verde.
    for (const nombre of ['TORNILLO ROSARIO', 'SEMILLA DE VERDEO', 'CAÑO GRISALLA']) {
      expect(colorDelProducto(nombre), nombre).toBeNull()
    }
  })

  it('deja afuera los ambiguos', () => {
    // "CREMA" es casi siempre una crema limpiadora y no un color. Un punto
    // que miente es peor que ningún punto.
    expect(colorDelProducto('CREMA LIMPIADORA X 500')).toBeNull()
  })

  it('lo que no nombra un color no tiene color', () => {
    expect(colorDelProducto('TORNILLO 6 x 1/4')).toBeNull()
  })
})

describe('el color pintado a mano en el Excel', () => {
  it('reconoce la paleta de Excel, que no es la misma que la de la pantalla', () => {
    // El amarillo de Excel es FFFF00 y el de la pantalla EAB308: el mismo
    // color para quien lo mira.
    for (const [hex, esperado] of [
      ['FFFFFF00', 'amarillo'],
      ['FFFF0000', 'rojo'],
      ['FF0070C0', 'azul'],
      ['FF00B050', 'verde'],
      ['FF000000', 'negro'],
      ['FFFFFFFF', 'blanco'],
      ['FF7030A0', 'violeta'],
      ['FFFFC000', 'amarillo'],
    ] as const) {
      expect(colorMasParecido(hex)?.nombre, hex).toBe(esperado)
    }
  })

  it('acepta el formato con y sin alfa, y con numeral', () => {
    expect(colorMasParecido('#FF0000')?.nombre).toBe('rojo')
    expect(colorMasParecido('FFFF0000')?.nombre).toBe('rojo')
  })

  it('lo que no se parece a ninguno no se marca', () => {
    // Adivinarle el más cercano sería ponerle un color al azar.
    expect(colorMasParecido('no es un color')).toBeNull()
  })

  it('busca por nombre el que se escribe a mano', () => {
    expect(colorPorNombre('AZUL')?.nombre).toBe('azul')
    expect(colorPorNombre(' bronce ')?.nombre).toBe('bronce')
    expect(colorPorNombre('azulado')).toBeNull()
  })
})

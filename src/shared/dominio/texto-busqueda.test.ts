import { describe, expect, it } from 'vitest'
import { construirTextoBusqueda, normalizarTexto, sinEspacios } from './texto-busqueda'

describe('normalizarTexto', () => {
  it('pasa a minúsculas', () => {
    expect(normalizarTexto('CAÑO PVC')).toBe('cano pvc')
  })

  it('saca los acentos', () => {
    expect(normalizarTexto('Bulonería')).toBe('buloneria')
    expect(normalizarTexto('CAÑERÍA')).toBe('caneria')
  })

  it('conserva las fracciones, que en ferretería son el dato', () => {
    expect(normalizarTexto('CAÑO 1/2')).toBe('cano 1/2')
    expect(normalizarTexto('CODO 3/4"')).toBe('codo 3/4"')
    expect(normalizarTexto('MECHA 1.5 MM')).toBe('mecha 1.5 mm')
  })

  it('convierte el resto de la puntuación en separador', () => {
    expect(normalizarTexto('TORNILLO (CABEZA PLANA), X10')).toBe('tornillo cabeza plana x10')
    expect(normalizarTexto('CABLE 2x1,5')).toBe('cable 2x1 5')
  })

  it('colapsa los espacios de más', () => {
    expect(normalizarTexto('  SIFON    C/CAPSULA   ')).toBe('sifon c/capsula')
  })

  it('con texto vacío devuelve vacío', () => {
    expect(normalizarTexto('')).toBe('')
    expect(normalizarTexto('   ')).toBe('')
    expect(normalizarTexto('---')).toBe('')
  })
})

describe('sinEspacios', () => {
  it('pega todas las palabras', () => {
    expect(sinEspacios('an afe de 2 hornallas')).toBe('anafede2hornallas')
  })
})

describe('construirTextoBusqueda', () => {
  it('incluye nombre, código y grupo', () => {
    const texto = construirTextoBusqueda({
      nombre: 'CAÑO PVC 1/2',
      codigoInterno: '1234',
      grupo: 'SANITARIOS',
    })
    expect(texto).toContain('cano pvc 1/2')
    expect(texto).toContain('1234')
    expect(texto).toContain('sanitarios')
  })

  it('agrega la forma pegada cuando el nombre tiene espacios', () => {
    const texto = construirTextoBusqueda({ nombre: 'AN AFE DE 2 HORNALLAS' })
    expect(texto).toContain('an afe de 2 hornallas')
    expect(texto).toContain('anafede2hornallas')
  })

  it('no duplica cuando el texto no tiene espacios', () => {
    expect(construirTextoBusqueda({ nombre: 'MARTILLO' })).toBe('martillo')
  })

  it('no repite fragmentos iguales', () => {
    const texto = construirTextoBusqueda({ nombre: 'GARRAFAS', grupo: 'GARRAFAS' })
    expect(texto).toBe('garrafas')
  })

  it('tolera grupo nulo o ausente', () => {
    expect(construirTextoBusqueda({ nombre: 'PINZA', grupo: null })).toBe('pinza')
    expect(construirTextoBusqueda({ nombre: 'PINZA' })).toBe('pinza')
  })

  describe('casos reales de la planilla, con espacios metidos adentro de las palabras', () => {
    // Son los que justifican indexar la forma pegada: el mismo producto aparece
    // escrito de las dos maneras en distintas filas de la lista.
    const casos: Array<[string, string]> = [
      ['AN AFE DE 2 HORNALLAS GAS ENVASADO', 'anafe'],
      ['B ULONERIA CRIST', 'buloneria'],
      ['SOP LETES', 'sopletes'],
      ['MA TAFUEGO P/AUTOS DE 1K', 'matafuego'],
      ['FA ROL A KE ROSENE GRANDE', 'farol'],
      ['CA BO P/MAR TILLOS RECTO', 'cabo'],
      ['TA RUGOS', 'tarugos'],
      ['FI SCHER', 'fischer'],
    ]

    it.each(casos)('buscar en "%s" encuentra "%s"', (nombre, consulta) => {
      const texto = construirTextoBusqueda({ nombre })
      expect(texto).toContain(consulta)
    })
  })
})

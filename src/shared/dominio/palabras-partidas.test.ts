import { describe, expect, it } from 'vitest'
import { construirLexico, normalizarPalabra, unirPalabrasPartidas } from './palabras-partidas'

/**
 * Un léxico chico y explícito, para que cada caso diga por qué da lo que da.
 *
 * Las palabras del "diccionario" son las que existen en español; las de la
 * "lista" son las que aparecen escritas juntas en el catálogo, con su
 * frecuencia. La diferencia entre las dos es justamente lo que decide los
 * casos difíciles.
 */
const lexico = construirLexico(
  [
    'tornillo', 'tornillos', 'anafe', 'farol', 'base', 'cable', 'clavos',
    'plastico', 'caño', 'cano', 'gas', 'natural', 'mecha', 'copa', 'media',
    'caña', 'se', 'la', 'vos', 'fa', 'rol', 'pie', 'descarga', 'aerosol',
    'cinta', 'metrica', 'cortar', 'corta', 'con',
  ],
  // Cada texto aporta sus palabras sueltas al conteo de "aparece junta".
  [
    'PIEZAS PIEZAS PIEZAS PIEZAS',
    'EMTOP EMTOP EMTOP EMTOP',
    'FAROL FAROL FAROL',
    'SDS SDS SDS',
    'MECHACOPA',
  ],
)

describe('unir palabras partidas', () => {
  it('une cuando una parte no es una palabra', () => {
    expect(unirPalabrasPartidas('TOR NILLO', lexico).texto).toBe('TORNILLO')
    expect(unirPalabrasPartidas('AN AFE', lexico).texto).toBe('ANAFE')
    expect(unirPalabrasPartidas('BA SE', lexico).texto).toBe('BASE')
  })

  it('no toca dos palabras de verdad que no aparecen juntas en la lista', () => {
    expect(unirPalabrasPartidas('GAS NATURAL', lexico).texto).toBe('GAS NATURAL')
    expect(unirPalabrasPartidas('MEDIA CAÑA', lexico).texto).toBe('MEDIA CAÑA')
    expect(unirPalabrasPartidas('CINTA METRICA', lexico).texto).toBe('CINTA METRICA')
  })

  it('sí une dos palabras de verdad cuando la lista las escribe juntas', () => {
    // "MECHACOPA" aparece una sola vez: no alcanza.
    expect(unirPalabrasPartidas('MECHA COPA', lexico).texto).toBe('MECHA COPA')
    // "PIEZAS" aparece cuatro veces junta: lo partido es el error.
    expect(unirPalabrasPartidas('PIE ZAS', lexico).texto).toBe('PIEZAS')
  })

  it('resuelve los cortes en tres pedazos mirando la frase entera', () => {
    // De a dos daría "CLA" y "VOS", que no lleva a ningún lado. Entera da
    // "CLAVOS", que es una palabra.
    expect(unirPalabrasPartidas('C LA VOS', lexico).texto).toBe('CLAVOS')
    expect(unirPalabrasPartidas('P LAS TICO', lexico).texto).toBe('PLASTICO')
  })

  it('acepta marcas y jerga que no están en ningún diccionario', () => {
    expect(unirPalabrasPartidas('E MTOP', lexico).texto).toBe('EMTOP')
    expect(unirPalabrasPartidas('S DS', lexico).texto).toBe('SDS')
  })

  it('no pega nada a la X de las medidas', () => {
    expect(unirPalabrasPartidas('3 X 20 MT', lexico).texto).toBe('3 X 20 MT')
  })

  it('no pega a través de un número', () => {
    // El caso real: "1M" y "A" terminaban como "1MA".
    expect(unirPalabrasPartidas('CAÑO DE 40 X 1M A WAD', lexico).texto).toBe(
      'CAÑO DE 40 X 1M A WAD',
    )
  })

  it('trata la A y la Y sueltas como palabras, no como pedazos', () => {
    expect(unirPalabrasPartidas('20 A 42 CM', lexico).texto).toBe('20 A 42 CM')
    // Pero si pegarla forma una palabra del diccionario, se pega igual.
    expect(unirPalabrasPartidas('A EROSOL', lexico).texto).toBe('AEROSOL')
  })

  it('respeta lo que viene pegado adelante y atrás', () => {
    expect(unirPalabrasPartidas('C/COR TA', lexico).texto).toBe('C/CORTA')
    expect(unirPalabrasPartidas('DE SCARGA.', lexico).texto).toBe('DESCARGA.')
  })

  it('conserva las tildes del texto original', () => {
    // El diccionario se consulta sin tildes, pero lo que se escribe es lo que
    // el usuario tipeó.
    const conTilde = construirLexico(['cano'], [])
    expect(unirPalabrasPartidas('CÁ NO', conTilde).texto).toBe('CÁNO')
  })

  it('normaliza los espacios de más', () => {
    expect(unirPalabrasPartidas('TOR   NILLO    LARGO', lexico).texto).toBe('TORNILLO LARGO')
  })

  it('avisa qué pedazos quedaron sin resolver', () => {
    const r = unirPalabrasPartidas('XYZ QWE', lexico)
    expect(r.texto).toBe('XYZ QWE')
    expect(r.fragmentosSinResolver).toEqual(['XYZ', 'QWE'])
  })

  it('no inventa cambios donde no hay nada que arreglar', () => {
    const r = unirPalabrasPartidas('TORNILLO CON BASE', lexico)
    expect(r.cambio).toBe(false)
  })

  it('aguanta el texto vacío', () => {
    expect(unirPalabrasPartidas('', lexico).cambio).toBe(false)
    expect(unirPalabrasPartidas('   ', lexico).cambio).toBe(false)
  })
})

describe('normalizar para buscar en el diccionario', () => {
  it('saca las tildes pero conserva la eñe', () => {
    expect(normalizarPalabra('estándar')).toBe('ESTANDAR')
    expect(normalizarPalabra('caño')).toBe('CAÑO')
  })
})

describe('las palabras de dos letras', () => {
  const conTela = construirLexico(
    ['tela', 'esmeril', 'farol', 'faroles', 'butano', 'gas', 'media', 'caña', 'rol', 'fa', 'te', 'la'],
    [],
  )

  it('une "TE LA" en "TELA": acá no son un artículo, son media palabra', () => {
    expect(unirPalabrasPartidas('TE LA ESMERIL 40', conTela).texto).toBe('TELA ESMERIL 40')
  })

  it('une "FA ROLES" y "BU TANO"', () => {
    expect(unirPalabrasPartidas('FA ROLES', conTela).texto).toBe('FAROLES')
    expect(unirPalabrasPartidas('SOPLETE GAS BU TANO', conTela).texto).toBe('SOPLETE GAS BUTANO')
  })

  it('pero no toca las que sí se usan sueltas', () => {
    expect(unirPalabrasPartidas('CAÑO DE BRONCE', conTela).texto).toBe('CAÑO DE BRONCE')
    expect(unirPalabrasPartidas('TAPA SIN ROSCA', conTela).texto).toBe('TAPA SIN ROSCA')
  })

  it('y las de cuatro letras para arriba siguen necesitando prueba', () => {
    expect(unirPalabrasPartidas('MEDIA CAÑA', conTela).texto).toBe('MEDIA CAÑA')
  })
})

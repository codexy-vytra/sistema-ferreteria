import { describe, expect, it } from 'vitest'
import { expandirAbreviaturas, nombreParaLaLista, sacarMedida } from './nombre-limpio'

describe('sacar del nombre la medida que ya tiene su columna', () => {
  it('el caso que reportó el dueño', () => {
    expect(sacarMedida('DISCO DE 4 1/2 CADENA MOTOSIERRA 13DTES', '4 1/2')).toBe(
      'DISCO CADENA MOTOSIERRA 13DTES',
    )
  })

  it('se lleva el "de" que ataba la medida', () => {
    // Sin esto queda "DISCO DE CADENA", que suena a otra cosa.
    expect(sacarMedida('DISCO DE 4 1/2 p/ METAL', '4 1/2')).toBe('DISCO p/ METAL')
  })

  it('también se lleva la "x"', () => {
    expect(sacarMedida('CABLE HDMI x 2 mts', '2 mts')).toBe('CABLE HDMI')
  })

  it('la saca del final', () => {
    expect(sacarMedida('TUERCA 1/2', '1/2')).toBe('TUERCA')
  })

  it('cuando está dos veces, las saca todas', () => {
    // La planilla repite la medida adentro del mismo nombre: "GRAMPA 1/2
    // OMEGA 1/2". Sacando una sola, volver a correr el script sacaba la
    // siguiente y el catálogo cambiaba en cada corrida.
    expect(sacarMedida('GRAMPA 1/2 OMEGA 1/2', '1/2')).toBe('GRAMPA OMEGA')
  })

  it('correrlo dos veces da lo mismo que correrlo una', () => {
    for (const [nombre, medida] of [
      ['GRAMPA 1/2 OMEGA 1/2', '1/2'],
      ['ACCESORIOS C.CANAL 14 X 7 CURVA 14 X 7', '14 x 7'],
      ['DISCO DE 4 1/2 CADENA MOTOSIERRA', '4 1/2'],
    ] as const) {
      const una = sacarMedida(nombre, medida)
      expect(sacarMedida(una, medida)).toBe(una)
    }
  })

  it('no toca el nombre si la medida no está adentro', () => {
    expect(sacarMedida('MARTILLO CARPINTERO', '500 GR')).toBe('MARTILLO CARPINTERO')
  })

  it('no toca el nombre si no hay medida', () => {
    expect(sacarMedida('MARTILLO CARPINTERO', null)).toBe('MARTILLO CARPINTERO')
  })

  it('deja el nombre largo antes que dejarlo mutilado', () => {
    // Sacarle "10MM" a "10MM" no deja nada que nombre al artículo.
    expect(sacarMedida('10MM', '10MM')).toBe('10MM')
  })

  it('compara sin acentos ni mayúsculas, como está escrita', () => {
    expect(sacarMedida('BARRAL EXTENSIBLE 1 A 2 MT.', '2 mt')).toBe('BARRAL EXTENSIBLE 1 A')
  })
})

describe('escribir enteras las abreviaturas', () => {
  it('separa la palabra del número que la planilla le pegó', () => {
    expect(expandirAbreviaturas('CADENA MOTOSIERRA 13DTES')).toBe('CADENA MOTOSIERRA 13 DIENTES')
  })

  it('expande las que tienen una sola lectura', () => {
    expect(expandirAbreviaturas('CODO BCE 1/2')).toBe('CODO BRONCE 1/2')
    expect(expandirAbreviaturas('TACO PLAST.')).toBe('TACO PLASTICO')
    expect(expandirAbreviaturas('JUEGO 6 PZAS')).toBe('JUEGO 6 PIEZAS')
  })

  it('respeta cómo estaba escrita', () => {
    expect(expandirAbreviaturas('lija bca')).toBe('lija blanca')
  })

  it('no toca las ambiguas', () => {
    // "EXT" es exterior o extensible, "REF" es reforzado o referencia, "MET"
    // es metal o métrica. Expandir una mal hace que el nombre diga algo que
    // no es.
    for (const corta of ['EXT', 'REF', 'MET', 'COD']) {
      expect(expandirAbreviaturas(`PIEZA ${corta} 1/2`)).toBe(`PIEZA ${corta} 1/2`)
    }
  })

  it('no toca las unidades: eso es medida, no nombre', () => {
    expect(expandirAbreviaturas('CABLE 2 MTS 10 MM')).toBe('CABLE 2 MTS 10 MM')
  })

  it('deja la notación del oficio como está', () => {
    // Nadie pide un codo "macho hembra": pide un codo MH.
    expect(expandirAbreviaturas('CODO MH')).toBe('CODO MH')
    expect(expandirAbreviaturas('DESTORNILLADOR PH 2')).toBe('DESTORNILLADOR PH 2')
  })

  it('no separa un número de una palabra que no es abreviatura', () => {
    // "4X100" y "220V" se quedan como están.
    expect(expandirAbreviaturas('LLAVE 220V')).toBe('LLAVE 220V')
  })
})

describe('el nombre listo para la lista', () => {
  it('hace las dos cosas de una', () => {
    expect(nombreParaLaLista('DISCO DE 4 1/2 CADENA MOTOSIERRA 13DTES', '4 1/2')).toBe(
      'DISCO CADENA MOTOSIERRA 13 DIENTES',
    )
  })
})

describe('los paréntesis quedan emparejados', () => {
  it('no deja el paréntesis colgando cuando la medida estaba adentro', () => {
    expect(sacarMedida('CERR. CORREDIZA (325 X 26 )', '325 x 26')).toBe('CERR. CORREDIZA')
  })

  it('tampoco deja uno abierto sin cerrar', () => {
    expect(sacarMedida('SOPORTE ( 50 MM', '50 MM')).toBe('SOPORTE')
  })

  it('no toca los que sí están emparejados', () => {
    expect(sacarMedida('CIF ANTIGRASA 500CC (mtr musc.)', '500CC')).toBe(
      'CIF ANTIGRASA (mtr musc.)',
    )
  })
})

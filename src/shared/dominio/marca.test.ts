import { describe, expect, it } from 'vitest'
import { extraerMarca, extraerMarcas, quitarMarcas } from './marca'

/** Los nombres salen tal cual de la planilla de la ferretería. */
describe('extraerMarca', () => {
  describe('reconoce la marca escrita en el nombre', () => {
    const casos: Array<[string, string]> = [
      // La planilla le come la te y escribe "PAROLL": es Patroll, la
      // segunda marca de Herracor.
      ['DISCO  DIAMANTADO     4 1/2  PAROLL AMARILLO CONT', 'Patroll'],
      ['DISCO  DIAMANTADO      4 1/2   PATROLL      TURBO', 'Patroll'],
      ['CI NTA  AISLADORA  TACSA  10 mt.', 'Tacsa'],
      ['CINTA AISLADORA PYTHON 10MT', 'Python'],
      ['ANAFE GAS BUTANO VALIJA brogas', 'Brogas'],
      ['SI LICONA Sikaseal 100 TTE', 'Sika'],
      ['TOMA EXT. BINOR. simple CIOCCA', 'Ciocca'],
    ]
    it.each(casos)('en "%s" reconoce %s', (nombre, marca) => {
      expect(extraerMarca(nombre)).toBe(marca)
    })
  })

  describe('tolera los espacios metidos adentro de la palabra', () => {
    it('"HERRA COR" es Herracor', () => {
      expect(extraerMarca('DISCO  DIAMANTADO  4 1/2 LISO   HERRA COR   SMY')).toBe('Herracor')
    })
    it('"PO XIPOL" es Poxipol', () => {
      expect(extraerMarca('ADHESIVO PO XIPOL 10 MINUTOS')).toBe('Poxipol')
    })
  })

  describe('NO inventa marcas', () => {
    // Es lo que más importa: una marca falsa en la tabla es peor que una celda
    // vacía, porque nadie la revisa.
    it('"3MM" no es la marca 3M', () => {
      expect(extraerMarca('CAÑO DE 3MM REFORZADO')).toBeNull()
    })

    it('pero "3M" sí lo es', () => {
      expect(extraerMarca('CIN TA  AISLADORA  3M  9   MT')).toBe('3M')
    })

    it('"NEUMATICO" no es la marca NEO', () => {
      expect(extraerMarca('INFLADOR PARA NEUMATICOS')).toBeNull()
    })

    it('un producto sin marca devuelve null', () => {
      expect(extraerMarca('MARTILLO CARPINTERO')).toBeNull()
      expect(extraerMarca('CAÑO EPOXI 1/2')).toBeNull()
      expect(extraerMarca('TORNILLO HEXAGONAL 1/4 X 2')).toBeNull()
    })

    it('un nombre vacío no rompe', () => {
      expect(extraerMarca('')).toBeNull()
      expect(extraerMarca('   ')).toBeNull()
    })
  })

  describe('cuando encajan varias, gana la más específica', () => {
    it('"PATROLL" gana sobre "PATROL"', () => {
      expect(extraerMarca('DISCO PATROLL TURBO')).toBe('Patroll')
    })
  })
})

describe('sacar la marca del nombre', () => {
  it('la saca cuando va al final', () => {
    expect(quitarMarcas('LLAVE AJUSTABLE DE 6 PULGADAS EMTOP', ['Emtop'])).toBe(
      'LLAVE AJUSTABLE DE 6 PULGADAS',
    )
  })

  it('la saca cuando va al principio', () => {
    expect(quitarMarcas('PRIVE 101 CERRADURA PTA PLACA', ['Prive'])).toBe('101 CERRADURA PTA PLACA')
  })

  it('se lleva el REF que la acompaña', () => {
    // "451697 REF tossal" es "referencia Tossal": sacando solo la marca
    // quedaba un "REF" colgado.
    expect(quitarMarcas('CANILLA ESFERICA BCE 3/4 REF tossal', ['Tossal'])).toBe(
      'CANILLA ESFERICA BCE 3/4',
    )
  })

  it('NO toca el "tipo tal": ahí la marca dice a qué se parece', () => {
    expect(quitarMarcas('CERRADURA TIPO YALE', ['Yale'])).toBe('CERRADURA TIPO YALE')
  })

  it('aguanta la marca escrita con los espacios de la planilla', () => {
    expect(quitarMarcas('AMOLADORA HERRA COR 115', ['Herracor'])).toBe('AMOLADORA 115')
  })

  it('devuelve el nombre original si al sacarla no queda nada', () => {
    expect(quitarMarcas('EMTOP', ['Emtop'])).toBe('EMTOP')
  })

  it('saca dos marcas cuando el nombre trae las dos', () => {
    expect(quitarMarcas('MECHA EMTOP STANLEY 6MM', ['Emtop', 'Stanley'])).toBe('MECHA 6MM')
  })
})

describe('todas las marcas del nombre', () => {
  it('devuelve las dos cuando hay dos', () => {
    expect(extraerMarcas('MECHA EMTOP STANLEY 6MM').sort()).toEqual(['Emtop', 'Stanley'])
  })

  it('no devuelve más de dos', () => {
    expect(extraerMarcas('EMTOP STANLEY BOSCH MAKITA').length).toBe(2)
  })

  it('lista vacía cuando no nombra ninguna', () => {
    expect(extraerMarcas('CAÑO EPOXI 1/2')).toEqual([])
  })
})

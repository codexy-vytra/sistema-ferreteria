import { describe, expect, it } from 'vitest'
import { separarCodigos } from './codigos-en-nombre'

/** Todos los nombres salen tal cual de la planilla de la ferretería. */
describe('separarCodigos', () => {
  describe('códigos pegados al nombre', () => {
    const casos: Array<[string, string, string[]]> = [
      ['TEE 1 PPN 024197', 'TEE 1 PPN', ['024197']],
      ['CAÑO EPOXI 1/2 130001', 'CAÑO EPOXI 1/2', ['130001']],
      ['CUERITO DE 3/4 COMP. 412013', 'CUERITO DE 3/4 COMP', ['412013']],
      ['CUERITO DE 1/2 SIMP. SILICON 346013', 'CUERITO DE 1/2 SIMP. SILICON', ['346013']],
      ['ANAFE GAS BUTANO VALIJA brogas 01-1134', 'ANAFE GAS BUTANO VALIJA brogas', ['01-1134']],
      ['DISCOS 178 X 1,6 X 22 SECUR METAL 01-813', 'DISCOS 178 X 1,6 X 22 SECUR METAL', ['01-813']],
      ['BISAGRAS NACIONALES HIERRO PULIDO LIBRO 25 RIO-144', 'BISAGRAS NACIONALES HIERRO PULIDO LIBRO 25', ['RIO-144']],
    ]

    it.each(casos)('de "%s" deja "%s"', (entrada, nombre, codigos) => {
      expect(separarCodigos(entrada)).toEqual({ nombre, codigos })
    })
  })

  it('junta varios códigos de un mismo nombre', () => {
    const r = separarCodigos('CAÑO P PN 1/2 BICAPA 450125 024197')
    expect(r.nombre).toBe('CAÑO P PN 1/2 BICAPA')
    expect(r.codigos).toEqual(['450125', '024197'])
  })

  it('no repite un código que aparece dos veces', () => {
    expect(separarCodigos('CAÑO 130001 PVC 130001').codigos).toEqual(['130001'])
  })

  describe('no se come lo que no es un código', () => {
    it('deja las medidas en paz', () => {
      expect(separarCodigos('CAÑO EPOXI 1/2')).toEqual({ nombre: 'CAÑO EPOXI 1/2', codigos: [] })
      expect(separarCodigos('TIRAFONDOS 1/4 X 1 1/4').codigos).toEqual([])
    })

    it('un número de cuatro cifras es una medida, no un código', () => {
      // "2200" es la potencia del soldador: con el umbral en 4 dígitos se
      // perdían medidas reales.
      expect(separarCodigos('SOPLETE TECHISTA 1/2 O 3/8 X 2200')).toEqual({
        nombre: 'SOPLETE TECHISTA 1/2 O 3/8 X 2200',
        codigos: [],
      })
    })

    it('un nombre común queda igual', () => {
      expect(separarCodigos('MARTILLO CARPINTERO')).toEqual({
        nombre: 'MARTILLO CARPINTERO',
        codigos: [],
      })
    })
  })

  describe('casos de borde', () => {
    it('si el nombre ERA el código, no lo saca', () => {
      // Dejar el renglón vacío sería peor que mostrar el código.
      expect(separarCodigos('548919')).toEqual({ nombre: '548919', codigos: [] })
    })

    it('un nombre vacío no rompe', () => {
      expect(separarCodigos('')).toEqual({ nombre: '', codigos: [] })
      expect(separarCodigos('   ')).toEqual({ nombre: '', codigos: [] })
    })

    it('limpia la puntuación que queda colgando al final', () => {
      expect(separarCodigos('VALVULA DE PASO - 024197').nombre).toBe('VALVULA DE PASO')
    })
  })
})

describe('los códigos que no son solo números', () => {
  it('separa los códigos de Emtop, que empiezan con ET-', () => {
    const r = separarCodigos('CUCHILLA ACERO INOX. 8\'\' ET-EMKK1181')
    expect(r.codigos).toContain('ET-EMKK1181')
    expect(r.nombre).not.toContain('ET-')
  })

  it('separa los códigos de letras y números de seis caracteres', () => {
    expect(separarCodigos('PALA FORJADA DE PUNTA GHE101').codigos).toEqual(['GHE101'])
    expect(separarCodigos('TERRAJA PLASTICA C/ COGINETE 1/2 PPN NEI312').codigos).toEqual(['NEI312'])
    expect(separarCodigos('DISCO DE GOMA 115 P/AMOL rolls RO4010').codigos).toEqual(['RO4010'])
  })

  it('NO se come las medidas que también son seis caracteres', () => {
    // "360X60" es el rodado de una carretilla y "1000gr" un pote de grasa.
    // Los dos tienen seis caracteres alfanuméricos; ninguno es un código.
    expect(separarCodigos('RUEDA P/CARRETILLA PLASTICA 360X60').codigos).toEqual([])
    expect(separarCodigos('GRASA AMARILLA 1000gr').codigos).toEqual([])
  })

  it('deja pasar lo que no mide seis: es modelo, no código', () => {
    expect(separarCodigos('ANAFE GAS NATURAL ALI10').codigos).toEqual([])
    expect(separarCodigos('BRAZO ARTICULADO MARX121').codigos).toEqual([])
  })
})

describe('el "cod." que anuncia al código', () => {
  it('se va junto con el código', () => {
    const r = separarCodigos('SOPLETE GASTRONOMICO c/ encend. cod. ET-EMFG1602')
    expect(r.codigos).toEqual(['ET-EMFG1602'])
    expect(r.nombre).toBe('SOPLETE GASTRONOMICO c/ encend')
  })

  it('también sin el punto', () => {
    expect(separarCodigos('ENGRAMPADORA COD ET-ESGU1001').nombre).toBe('ENGRAMPADORA')
  })

  it('el código que queda guardado no se lleva el "cod" adentro', () => {
    expect(separarCodigos('TEE 1 PPN cod. 024197').codigos).toEqual(['024197'])
  })
})

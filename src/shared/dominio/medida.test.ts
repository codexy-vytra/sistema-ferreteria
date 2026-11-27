import { describe, expect, it } from 'vitest'
import { extraerMedida } from './medida'

/**
 * Todos los nombres de estos tests salen tal cual de la planilla de la
 * ferretería. Lo que importa no es que extraiga "algo", sino que no invente
 * medidas donde hay códigos de proveedor.
 */
describe('extraerMedida', () => {
  describe('fracciones, que son la medida más común en ferretería', () => {
    const casos: Array<[string, string]> = [
      ['CAÑO EPOXI 1/2 130001', '1/2'],
      ['CUERITO DE 3/4 SIMP. 346007', '3/4'],
      ['TIRAFONDOS 1/4 X 1 1/4', '1/4 x 1 1/4'],
      ['TIRAFONDOS 1/4 X 1', '1/4 x 1'],
      ['SOPLETE TECHISTA 1/2 O 3/8 X 2200', '3/8 x 2200'],
    ]
    it.each(casos)('de "%s" saca "%s"', (nombre, esperado) => {
      expect(extraerMedida(nombre)).toBe(esperado)
    })
  })

  describe('cadenas de dimensiones', () => {
    const casos: Array<[string, string]> = [
      ['BOLSAS ESCOMBRO X 10U. 45 X 0,65', '45 x 0,65'],
      ['DISCOS 115 X 1,6 X 22 TYROLIT METAL', '115 x 1,6 x 22'],
      ['CA NASTO RECTANGULAR 80 X 30 X 40', '80 x 30 x 40'],
      ['BISAGRAS P/ CARPINTERO REVER. 2 X 3 X 1 1/2', '2 x 3 x 1 1/2'],
    ]
    it.each(casos)('de "%s" saca "%s"', (nombre, esperado) => {
      expect(extraerMedida(nombre)).toBe(esperado)
    })
  })

  describe('números con unidad', () => {
    const casos: Array<[string, string]> = [
      ['ESQUINERO ANG. PLANOS 75MM', '75MM'],
      ['PLANCHUELAS HIERRO 175MM.', '175MM'],
      ['CA BO P/MAR TILLOS RECTO DE 0.40mts.', '0.40mts'],
      ['REGLA DE ACERO DE 100cm.', '100cm'],
      ['GARRAFAS DE GAS 2 KILOS .LLENA USADA', '2 KILOS'],
    ]
    it.each(casos)('de "%s" saca "%s"', (nombre, esperado) => {
      expect(extraerMedida(nombre)).toBe(esperado)
    })
  })

  describe('numerales', () => {
    it('en "CLAVOS X KG. N#14" la medida es el número del clavo, no el KG', () => {
      // "X KG" dice cómo se vende; "N#14" dice qué clavo es. La medida del
      // producto es la segunda.
      expect(extraerMedida('CLAVOS C/PERD/CHATA X KG. N#14')).toBe('N#14')
    })
    it('reconoce Nº8 cuando no hay otra medida', () => {
      expect(extraerMedida('ARANDELAS BCEADAS P/SUPLEMENT. BISAGRAS Nº8')).toBe('Nº8')
    })
  })

  describe('NO inventa medidas donde hay códigos', () => {
    // Es el caso que más importa: un código de proveedor en la columna de
    // medida ensucia la tabla entera y no se nota hasta que alguien lo lee.
    const sinMedida = [
      'MARTILLO',
      'PINZA UNIVERSAL',
      'DRAGO gustavo',
      'CINTAS AISLANTES',
      'SILICONA SIKAFLEX 1A',
    ]
    it.each(sinMedida)('de "%s" no saca nada', (nombre) => {
      expect(extraerMedida(nombre)).toBeNull()
    })

    it('un código largo de proveedor no es una medida', () => {
      expect(extraerMedida('PRODUCTO 346005')).toBeNull()
    })

    it('dos códigos separados por barra no son una fracción', () => {
      // Caso real: "175025/175007" se leía como fracción y terminaba en la
      // columna de medida. En ferretería no hay fracciones de seis cifras.
      expect(extraerMedida('TOMA EXT. BINOR. simple CIOCCA 175025/175007')).toBeNull()
      expect(extraerMedida('SOPLETE PARA GAS BUTANO 104/01 ALI104')).toBeNull()
    })

    it('un nombre vacío no rompe', () => {
      expect(extraerMedida('')).toBeNull()
      expect(extraerMedida('   ')).toBeNull()
    })
  })

  describe('anotaciones de la planilla que no son medidas', () => {
    it('"C/ 1/2 IVA" no es una medida y no tapa a la verdadera', () => {
      // El caso que mas ensuciaba la columna: "con medio IVA" dejaba una
      // garrafa de 2 kilos anotada como de 1/2.
      expect(extraerMedida('GARRAFAS DE GAS 2 KILOS .LLENA USADA C/ 1/2 IVA')).toBe('2 KILOS')
    })

    it('ignora "c/iva" y "+iva"', () => {
      expect(extraerMedida('CUCHARAS EL ROBLE c/iva')).toBeNull()
      expect(extraerMedida('DISCOS DIAMANTADOS +IVA')).toBeNull()
    })

    it('ignora un recordatorio entre parentesis', () => {
      expect(extraerMedida('PITON CERRADO (ACTUALIZAR PRECIO X CAJA)')).toBeNull()
    })

    it('con anotacion y medida real, se queda con la medida', () => {
      expect(extraerMedida('CAÑO PVC 1/2 c/iva')).toBe('1/2')
    })
  })

  describe('formato de salida', () => {
    it('normaliza los espacios alrededor de la X', () => {
      expect(extraerMedida('CAJA 20X30')).toBe('20 x 30')
    })
    it('normaliza los espacios de la fracción', () => {
      expect(extraerMedida('CAÑO 1 / 2 PVC')).toBe('1/2')
    })
    it('saca la puntuación del final', () => {
      expect(extraerMedida('TABLA DE 50cm,')).toBe('50cm')
    })
    it('descarta un fragmento demasiado largo para ser una medida', () => {
      expect(extraerMedida('X 1 X 2 X 3 X 4 X 5 X 6 X 7 X 8 X 9 X 10')).toBeNull()
    })
  })
})

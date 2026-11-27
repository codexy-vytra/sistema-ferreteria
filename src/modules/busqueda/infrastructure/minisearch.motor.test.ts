import { beforeAll, describe, expect, it } from 'vitest'
import type { ArticuloBuscable } from '../domain/articulo'
import { construirTextoBusqueda } from '@/shared/dominio/texto-busqueda'
import { MotorMiniSearch } from './minisearch.motor'

/**
 * Tests de relevancia.
 *
 * Son la red que evita que "mejorar la búsqueda" la empeore. Todos los nombres
 * de acá salen tal cual de la planilla de la ferretería, con los espacios
 * metidos adentro de las palabras incluidos: son los casos que de verdad hay
 * que resolver, no ejemplos de laboratorio.
 *
 * Cada caso dice qué va a tipear el vendedor y qué producto tiene que ver.
 */

interface Fila {
  codigo: string
  nombre: string
  grupo?: string
  lista?: string
  activo?: boolean
  popularidad?: number
  categoria?: string
  subcategoria?: string
}

const CATALOGO: Fila[] = [
  // Artículos que en el nombre no dicen su rubro. En el mostrador se piden
  // por el rubro --"dame los discos diamantados"-- y hasta ahora, buscándolo,
  // no salía ninguno.
  {
    codigo: '8101',
    nombre: 'PYC-4.3 AMARILLO CONT',
    categoria: 'DISCOS DIAMANTADOS',
  },
  {
    codigo: '8102',
    nombre: 'LISO SMY Herracor',
    categoria: 'DISCOS DIAMANTADOS',
  },
  {
    codigo: '8103',
    nombre: 'HOJA DE SIERRA 24 DIENTES',
    categoria: 'DISCOS VARIOS',
  },
  {
    codigo: '8104',
    nombre: 'T1 AGUJA CABEZA TANQUE',
    categoria: 'TORNILLOS MITOFIX',
    subcategoria: 'TANQ. PTA. AGUJA',
  },

  // Espacios metidos adentro de las palabras: el mismo producto escrito de las
  // dos formas en distintas filas de la planilla.
  { codigo: '1', nombre: 'ANAFE DE 1 HORNALLAS GAS ENVASADO. enloz.', grupo: 'distriplus /lucas' },
  { codigo: '2', nombre: 'AN AFE DE 2 HORNALLAS GAS ENVASADO. enloz.', grupo: 'distriplus /lucas' },
  { codigo: '5', nombre: 'ANAFE GAS BUTANO VALIJA brogas 01-1134', grupo: 'lucas / tebet' },
  { codigo: '30', nombre: 'SOPORTE P/MATAFU EGO', grupo: 'D RAGO' },
  { codigo: '31', nombre: 'MA TAFUEGO P/AUTOS DE 1K ABC', grupo: 'MATAFU EGOS' },
  { codigo: '36', nombre: 'SOPLETE TECHISTA 1/2 O 3/8 X 2200', grupo: 'SOP LETES' },
  { codigo: '37', nombre: 'SO PLETE TECHISTA 1/2 O 3/8 X 3800', grupo: 'SOP LETES' },

  // Medidas: lo que distingue un producto de otro.
  { codigo: '4685', nombre: 'CAÑO EPOXI 1/2 130001', grupo: 'SANITARIOS' },
  { codigo: '4689', nombre: 'CAÑO EPOXI 1/2 X METRO 130001', grupo: 'SANITARIOS' },
  { codigo: '4696', nombre: 'CAÑO P PN 3/4 BICAPA P PN 450125', grupo: 'SANITARIOS' },
  { codigo: '5482', nombre: 'CUERITO DE 1/2 SIMP. GOMA 346005', grupo: 'SANITARIOS' },
  { codigo: '5485', nombre: 'CUERITO DE 3/4 SIMP. 346007', grupo: 'SANITARIOS' },
  { codigo: '5491', nombre: 'CUERITO DE 3/4 COMP. 412013', grupo: 'SANITARIOS' },

  // Nombres compuestos con el encabezado de su familia.
  { codigo: '2513', nombre: 'TIRAFONDOS 1/4 X 1', grupo: 'BU LONERIA' },
  { codigo: '2514', nombre: 'TIRAFONDOS 1/4 X 1 1/4', grupo: 'BU LONERIA' },
  { codigo: '2505', nombre: 'TIRAFONDOS 3/16 X 1 1/4', grupo: 'BU LONERIA' },
  {
    codigo: '6070',
    nombre: 'BISAGRAS NACIONALES HIERRO PULIDO LIBRO 51',
    grupo: 'RIO DE LA PLATA',
  },
  { codigo: '6077', nombre: 'BISAGRAS NACIONALES BCE PULIDO LIBRO 51', grupo: 'RIO DE LA PLATA' },
  { codigo: '6618', nombre: 'CLAVOS C/PERD/CHATA X KG. N#14', grupo: 'RIO DE LA PLATA' },

  // Un producto dado de baja: se puede encontrar, pero nunca primero.
  { codigo: '9001', nombre: 'CUERITO DE 1/2 DISCONTINUADO', grupo: 'SANITARIOS', activo: false },

  // Popularidad: a igualdad de acierto, lo que más se vende va primero.
  { codigo: '7001', nombre: 'TORNILLO T1 CABEZA PLANA', popularidad: 500 },
  { codigo: '7002', nombre: 'TORNILLO T1 CABEZA REDONDA', popularidad: 5 },
]

function aBuscable(f: Fila): ArticuloBuscable {
  return {
    codigoInterno: f.codigo,
    nombre: f.nombre,
    textoBusqueda: construirTextoBusqueda({
      nombre: f.nombre,
      codigoInterno: f.codigo,
      grupo: f.grupo ?? null,
    }),
    marca: null,
    color: null,
    abreGrupo: false,
    colorLetra: null,
    medida: null,
    subcategoria: f.categoria ?? null,
    codigoDelProveedor: null,
    subdivision: f.subcategoria ?? null,
    precioActualizadoEn: null,
    codigosExternos: [],
    costo: '500.0000',
    precioLista: f.lista ?? '1000.00',
    precioEfectivo: '892.86',
    unidadesPorPrecio: null,
    otrosPrecios: [],
    costoSaleDe: null,
    stock: 10,
    stockMinimo: 0,
    controlaStock: true,
    activo: f.activo ?? true,
    grupo: f.grupo ?? null,
    popularidad: f.popularidad ?? 0,
  }
}

const motor = new MotorMiniSearch()

beforeAll(() => {
  motor.indexar(CATALOGO.map(aBuscable))
})

const codigos = (consulta: string, limite = 3) =>
  motor.buscar(consulta, { limite }).map((r) => r.producto.codigoInterno)

describe('búsqueda en el mostrador', () => {
  describe('espacios metidos adentro de las palabras', () => {
    // El caso que más rompe: "AN AFE" y "ANAFE" son el mismo producto escrito
    // de dos formas, y el vendedor siempre va a tipear la forma correcta.
    const casos: Array<[string, string]> = [
      ['anafe', '1'],
      ['matafuego', '31'],
      ['sopletes', '36'],
    ]

    it.each(casos)('"%s" encuentra el producto %s', (consulta, codigo) => {
      expect(codigos(consulta, 5)).toContain(codigo)
    })

    it('"anafe 2 hornallas" encuentra el de 2 hornallas, escrito "AN AFE"', () => {
      expect(codigos('anafe 2 hornallas')[0]).toBe('2')
    })
  })

  describe('medidas', () => {
    it('distingue 1/2 de 3/4', () => {
      const medio = codigos('cuerito 1/2')
      expect(medio).toContain('5482')
      expect(medio).not.toContain('5485')
    })

    it('"caño 1/2" no trae el de 3/4', () => {
      const r = codigos('cano 1/2')
      expect(r).toContain('4685')
      expect(r).not.toContain('4696')
    })

    it('no parte las fracciones: "1/4" se busca entero, no como "1" y "4"', () => {
      const r = codigos('tirafondo 1/4')

      // El de 3/16 x 1 1/4 también contiene "1/4" y es correcto que aparezca,
      // pero los de diámetro 1/4 van primero.
      expect(r.slice(0, 2).sort()).toEqual(['2513', '2514'])

      // La prueba de que la fracción no se partió: si "1/4" se hubiera
      // tokenizado como "1" y "4", el de 3/16 X 1 1/4 habría empatado o ganado,
      // y además entrarían productos que solo tienen un 1 y un 4 sueltos.
      expect(r).not.toContain('6070') // BISAGRAS ... LIBRO 51
    })

    it('encuentra por el encabezado de familia más la medida', () => {
      expect(codigos('bisagra 51', 5)).toContain('6070')
      expect(codigos('clavos n#14', 5)).toContain('6618')
    })
  })

  describe('por código', () => {
    it('el código exacto gana a cualquier coincidencia de texto', () => {
      expect(codigos('2513')[0]).toBe('2513')
    })

    it('encuentra por código parcial', () => {
      expect(codigos('251', 5)).toContain('2513')
    })
  })

  describe('acentos y mayúsculas', () => {
    it.each(['CAÑO', 'caño', 'cano', 'CANO'])('"%s" encuentra igual', (consulta) => {
      expect(codigos(consulta, 5).length).toBeGreaterThan(0)
    })
  })

  describe('orden de los resultados', () => {
    it('a igualdad de acierto, primero lo que más se vende', () => {
      expect(codigos('tornillo t1')[0]).toBe('7001')
    })

    it('los dados de baja nunca van primero', () => {
      const r = motor.buscar('cuerito 1/2', { limite: 5, incluirInactivos: true })
      expect(r[0]?.producto.codigoInterno).toBe('5482')
      expect(r.map((x) => x.producto.codigoInterno)).toContain('9001')
    })

    it('por defecto los dados de baja ni aparecen', () => {
      expect(codigos('cuerito 1/2', 10)).not.toContain('9001')
    })
  })

  describe('casos de borde', () => {
    it('una consulta vacía no devuelve nada', () => {
      expect(codigos('')).toEqual([])
      expect(codigos('   ')).toEqual([])
    })

    it('una consulta sin coincidencias devuelve lista vacía, no un error', () => {
      expect(codigos('xyzabc123noexiste')).toEqual([])
    })

    it('respeta el límite pedido', () => {
      expect(motor.buscar('cuerito', { limite: 2 })).toHaveLength(2)
    })

    it('informa cuántos productos tiene indexados', () => {
      expect(motor.cantidadIndexada).toBe(CATALOGO.length)
    })

    it('tolera un error de tipeo en una palabra larga', () => {
      expect(codigos('tirafondoz', 5)).toContain('2513')
    })

    it('NO tolera errores en palabras cortas, que traerían ruido', () => {
      // Con tolerancia en palabras de 3 letras, "pvc" empezaría a traer "pvb".
      expect(codigos('xyz', 5)).toEqual([])
    })
  })

  describe('rendimiento', () => {
    it('una búsqueda tarda menos de 16 ms', () => {
      const consultas = ['anafe', 'cuerito 1/2', 'tirafondo', 'bisagra 51', '2513']
      const inicio = performance.now()
      for (let i = 0; i < 100; i++) {
        for (const c of consultas) motor.buscar(c, { limite: 30 })
      }
      const promedio = (performance.now() - inicio) / (100 * consultas.length)
      expect(promedio).toBeLessThan(16)
    })
  })
})

describe('buscar por categoría', () => {
  // En el mostrador se pide por el rubro: "dame los discos diamantados". El
  // nombre del renglón muchas veces no lo dice --"PYC-4.3 AMARILLO CONT"--
  // porque el rubro ya estaba escrito arriba, en la planilla.

  it('trae los de una categoría aunque el nombre no la diga', () => {
    const encontrados = codigos('discos diamantados', 10)
    expect(encontrados).toContain('8101')
    expect(encontrados).toContain('8102')
  })

  it('no trae los de la categoría de al lado', () => {
    // "DISCOS VARIOS" comparte la primera palabra y no es lo mismo.
    expect(codigos('discos diamantados', 10)).not.toContain('8103')
  })

  it('con el nombre del rubro solo, trae los dos rubros', () => {
    const encontrados = codigos('discos', 10)
    expect(encontrados).toContain('8101')
    expect(encontrados).toContain('8103')
  })

  it('también busca por la subcategoría', () => {
    // Tal cual está escrita, con las abreviaturas de la planilla: lo que no
    // hace la búsqueda es desabreviar, y eso es otro problema.
    expect(codigos('tanq pta', 10)).toContain('8104')
  })

  it('el nombre sigue mandando: buscar por nombre no cambió', () => {
    expect(codigos('anafe butano')).toContain('5')
  })
})

describe('indexar sin trabar la pantalla', () => {
  it('encuentra lo mismo que indexando de una', async () => {
    const enTandas = new MotorMiniSearch()
    await enTandas.indexarSinTrabar(CATALOGO.map(aBuscable))
    expect(enTandas.cantidadIndexada).toBe(CATALOGO.length)
    expect(enTandas.buscar('anafe', { limite: 3 }).map((r) => r.producto.codigoInterno)).toEqual(
      codigos('anafe'),
    )
  })

  it('mientras arma el índice nuevo, sigue buscando en el que tenía', async () => {
    const enUso = new MotorMiniSearch()
    enUso.indexar(CATALOGO.slice(0, 1).map(aBuscable))
    const armando = enUso.indexarSinTrabar(CATALOGO.map(aBuscable))

    // Todavía no terminó: responde con el índice viejo, entero, no con uno a medias.
    expect(enUso.cantidadIndexada).toBe(1)
    await armando
    expect(enUso.cantidadIndexada).toBe(CATALOGO.length)
  })
})

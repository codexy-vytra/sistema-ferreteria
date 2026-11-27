import { describe, expect, it } from 'vitest'
import {
  claveDeProveedor,
  leerProveedorDeLaCelda,
  type ProveedoresConocidos,
} from './proveedor-de-la-celda'

const porClave = (nombres: string[]) => new Map(nombres.map((n) => [claveDeProveedor(n), n]))

const CONOCIDOS: ProveedoresConocidos = {
  firmes: porClave([
    'CERDA',
    'VALLE',
    'NICO',
    'LUCAS',
    'FERRALSUR',
    'DISTRIPLUS',
    'LUZMAR',
    'BAZAR',
    'PAPELERA',
    'PILAS',
    'BULOSUR',
    'RIO DE LA PLATA',
    'BULONERIA NORTE',
    'CENTRO BULONERIA',
    'VIEJO',
    'MIGUEL',
    'TOOLMAR',
  ]),
  dudosos: porClave(['PILAS MELE', 'DISTRINOR']),
  alias: new Map([
    ['mig', 'LUZMAR'],
    ['rio', 'RIO DE LA PLATA'],
    ['norte', 'BULONERIA NORTE'],
  ]),
  aSecas: new Map([['buloneria', 'CENTRO BULONERIA']]),
}

const leer = (celda: string) => leerProveedorDeLaCelda(celda, CONOCIDOS)

describe('a quién se refiere la columna A', () => {
  it('un proveedor de la lista', () => {
    expect(leer('CERDA')).toEqual({ tipo: 'proveedor', proveedor: 'CERDA', todos: ['CERDA'] })
  })

  it('partido en cualquier lado, como escribe la planilla', () => {
    expect(leer('C ERDA')).toMatchObject({ proveedor: 'CERDA' })
  })

  it('con varios, el principal es el primero', () => {
    expect(leer('DISTRIPLUS / LUCAS')).toEqual({
      tipo: 'proveedor',
      proveedor: 'DISTRIPLUS',
      todos: ['DISTRIPLUS', 'LUCAS'],
    })
  })

  it('el rubro al lado no tapa al proveedor', () => {
    expect(leer('SANITARIOS / cerda')).toMatchObject({ proveedor: 'CERDA' })
    expect(leer('ELECT. / NICO')).toMatchObject({ proveedor: 'NICO' })
  })

  it('el rubro partido por la planilla sigue siendo un rubro', () => {
    expect(leer('TA RUGOS')).toEqual({ tipo: 'rubro', rubro: 'TARUGOS' })
    expect(leer('CA BLES')).toEqual({ tipo: 'rubro', rubro: 'CABLES' })
  })

  it('solo el rubro no es un proveedor', () => {
    // La regla del dueño: "sanitarios" o "electricidad" son una categoría.
    expect(leer('SANITARIOS')).toEqual({ tipo: 'rubro', rubro: 'SANITARIOS' })
    expect(leer('ELECT.')).toEqual({ tipo: 'rubro', rubro: 'ELECTRICIDAD' })
  })

  it('BAZAR y PAPELERA son casas, aunque parezcan rubros', () => {
    expect(leer('BAZAR')).toMatchObject({ proveedor: 'BAZAR' })
    expect(leer('PAPELERA')).toMatchObject({ proveedor: 'PAPELERA' })
  })

  it('las abreviaturas de siempre', () => {
    expect(leer('MIG')).toMatchObject({ proveedor: 'LUZMAR' })
    expect(leer('NORTE')).toMatchObject({ proveedor: 'BULONERIA NORTE' })
  })

  it('el proveedor pegado a un código o a una marca', () => {
    expect(leer('RIO 6001')).toMatchObject({ proveedor: 'RIO DE LA PLATA' })
    expect(leer('RUHLMAN FERRALSUR')).toMatchObject({ proveedor: 'FERRALSUR' })
    expect(leer('LIMPIEZA VIEJO')).toMatchObject({ proveedor: 'VIEJO' })
  })

  it('una marca que trae otro: Emtop es de Distriplus', () => {
    expect(leer('EMTOP')).toMatchObject({ proveedor: 'DISTRIPLUS' })
  })

  it('la marca partida por la planilla sigue siendo la marca', () => {
    expect(leer('B OSCH')).toMatchObject({ proveedor: 'TOOLMAR' })
    expect(leer('BL ACK AND DEKER')).toMatchObject({ proveedor: 'TOOLMAR' })
  })

  it('BULONERIA a secas es la de Centro', () => {
    expect(leer('BULONERIA')).toEqual({
      tipo: 'proveedor',
      proveedor: 'CENTRO BULONERIA',
      todos: ['CENTRO BULONERIA'],
    })
  })

  it('pero si dice cuál, es esa', () => {
    // Acompañada, la bulonería es el estante: no le gana al que nombra.
    expect(leer('BULONERIA / bulosur')).toEqual({
      tipo: 'proveedor',
      proveedor: 'BULOSUR',
      todos: ['BULOSUR'],
    })
    expect(leer('bulosur / BULONERIA')).toMatchObject({ todos: ['BULOSUR'] })
  })

  it('un dudoso entero no se parte para encontrarle un firme adentro', () => {
    // "PILAS MELE" tiene adentro un PILAS que sí es firme. Partirlo sería
    // decidir justo lo que está en duda.
    expect(leer('PILAS MELE')).toEqual({ tipo: 'dudoso', dudoso: 'PILAS MELE', despues: [] })
  })

  it('DISTRINOR no se confunde con MIGUEL', () => {
    expect(leer('DISTRINOR')).toEqual({ tipo: 'dudoso', dudoso: 'DISTRINOR', despues: [] })
    expect(leer('MIGUEL')).toMatchObject({ proveedor: 'MIGUEL' })
  })

  it('si el primero nombrado está en duda, el principal está en duda', () => {
    // En "DISTRINOR / FERROBASE" se le compra a Distrinor. Quedarse con Ferrobase
    // sería saltearse justo lo que no se sabe.
    expect(leer('DISTRINOR / BULOSUR')).toEqual({
      tipo: 'dudoso',
      dudoso: 'DISTRINOR',
      despues: ['BULOSUR'],
    })
  })

  it('un "NO" es que ese proveedor no lo tiene', () => {
    // "GRILLETES LUCAS NO": se le preguntó a Lucas y no tiene grilletes.
    expect(leer('GRILLETES LUCAS NO')).not.toMatchObject({ proveedor: 'LUCAS' })
    expect(leer('MIG NO TIENE')).not.toMatchObject({ proveedor: 'LUZMAR' })
  })

  it('el NO de un pedazo no tapa a los otros', () => {
    expect(leer('LUCAS NO / BULOSUR')).toMatchObject({ proveedor: 'BULOSUR' })
  })

  it('lo que no reconoce lo devuelve tal cual, no lo inventa', () => {
    expect(leer('DARIA IRAT')).toEqual({ tipo: 'desconocido', texto: 'DARIA IRAT' })
  })

  it('la celda vacía es vacía', () => {
    expect(leer('')).toEqual({ tipo: 'vacia' })
    expect(leer('   ')).toEqual({ tipo: 'vacia' })
  })

  it('el c/iva no parte al proveedor en dos', () => {
    expect(leer('VALLE c/iva')).toMatchObject({ proveedor: 'VALLE' })
  })
})

import { describe, expect, it } from 'vitest'
import { leerColumnaProveedor, proveedorPrincipal, proveedoresEnFaltantes } from './columna-proveedor'

describe('leer la columna de proveedores', () => {
  it('con un solo proveedor, ese es el principal', () => {
    expect(leerColumnaProveedor('CERDA')).toEqual({
      nicho: null,
      marcas: [],
      proveedores: ['CERDA'],
    })
  })

  it('con varios, el principal es el primero de la izquierda', () => {
    const r = leerColumnaProveedor('distriplus /lucas / tebet')
    expect(r.proveedores).toEqual(['DISTRIPLUS', 'LUCAS', 'TEBET'])
    expect(proveedorPrincipal('distriplus /lucas / tebet')).toBe('DISTRIPLUS')
  })

  it('separa el rubro del proveedor', () => {
    expect(leerColumnaProveedor('SANITARIOS / cerda')).toEqual({
      nicho: 'SANITARIOS',
      marcas: [],
      proveedores: ['CERDA'],
    })
  })

  it('reconoce el rubro aunque venga solo', () => {
    expect(leerColumnaProveedor('ELECTRICIDAD')).toEqual({
      nicho: 'ELECTRICIDAD',
      marcas: [],
      proveedores: [],
    })
  })

  it('entiende las abreviaturas del rubro', () => {
    expect(leerColumnaProveedor('ELECT. / NICO').nicho).toBe('ELECTRICIDAD')
    expect(leerColumnaProveedor('LIMP. / carlos').nicho).toBe('LIMPIEZA')
  })

  it('separa el rubro pegado al proveedor sin barra', () => {
    expect(leerColumnaProveedor('CABOS LUCAS')).toEqual({
      nicho: 'CABOS',
      marcas: [],
      proveedores: ['LUCAS'],
    })
    expect(leerColumnaProveedor('CEMENTOS CEMAX')).toEqual({
      nicho: 'CEMENTOS',
      marcas: [],
      proveedores: ['CEMAX'],
    })
  })

  it('no parte un proveedor cuyo nombre arranca con una palabra del rubro', () => {
    // Sin la condición de que quede algo atrás, "DISCOS" solo se comería a sí
    // mismo y dejaría el renglón sin proveedor ni rubro.
    expect(leerColumnaProveedor('DISCOS')).toEqual({
      nicho: 'DISCOS',
      marcas: [],
      proveedores: [],
    })
  })

  it('saca el c/iva ANTES de separar, porque trae una barra adentro', () => {
    // Era el error que inventaba un proveedor llamado "VALLE C" 360 veces.
    expect(leerColumnaProveedor('VALLE c/iva').proveedores).toEqual(['VALLE'])
    expect(leerColumnaProveedor('LUCAS c/iva').proveedores).toEqual(['LUCAS'])
    expect(leerColumnaProveedor('VALLE c/ 1/2 IVA / CERDA').proveedores).toEqual(['VALLE', 'CERDA'])
  })

  it('tira lo que va entre paréntesis', () => {
    expect(leerColumnaProveedor('DAVID (tebet cod.290012)').proveedores).toEqual(['DAVID'])
  })

  it('no repite un proveedor nombrado dos veces', () => {
    expect(leerColumnaProveedor('LUCAS / lucas').proveedores).toEqual(['LUCAS'])
  })

  it('saca la marca que la columna nombra junto al proveedor', () => {
    // "SANTA J. / ferrobase" es una espátula Santa Juana comprada a Ferrobase.
    const r = leerColumnaProveedor('SANTA J. / ferrobase')
    expect(r.marcas).toEqual(['Santa Juana'])
    expect(r.proveedores).toEqual(['FERROBASE'])
  })

  it('separa la marca pegada al proveedor en el mismo trozo', () => {
    const r = leerColumnaProveedor('FERRANOVA TRAMONTINA')
    expect(r.marcas).toEqual(['Tramontina'])
    expect(r.proveedores).toEqual(['FERRANOVA'])
  })

  it('cuando la celda es solo una marca, el proveedor es quien la trae', () => {
    // A Emtop no se le compra: la trae Distriplus. Anotando a Emtop como
    // proveedor, la lista de pedidos tendría uno al que nadie puede comprarle.
    const r = leerColumnaProveedor('EMTOP')
    expect(r.marcas).toEqual(['Emtop'])
    expect(r.proveedores).toEqual(['DISTRIPLUS'])
  })

  it('si no se sabe quién trae la marca, se le compra a la marca misma', () => {
    const r = leerColumnaProveedor('POXIPOL')
    expect(r.marcas).toEqual(['Poxipol'])
    expect(r.proveedores).toEqual(['POXIPOL'])
  })

  it('no duplica a Distriplus cuando la celda ya lo nombra', () => {
    const r = leerColumnaProveedor('DISTRIPLUS / EMTOP')
    expect(r.marcas).toEqual(['Emtop'])
    expect(r.proveedores).toEqual(['DISTRIPLUS'])
  })

  it('pero si hay un proveedor de verdad, la marca no ocupa su lugar', () => {
    const r = leerColumnaProveedor('EMTOP / FERRALSUR')
    expect(r.marcas).toEqual(['Emtop'])
    expect(r.proveedores).toEqual(['FERRALSUR'])
  })

  it('aguanta una celda vacía', () => {
    expect(leerColumnaProveedor('')).toEqual({ nicho: null, marcas: [], proveedores: [] })
    expect(proveedorPrincipal('')).toBeNull()
  })
})

describe('los proveedores que nombra la hoja de faltantes', () => {
  it('toma el nombre tal cual cuando la celda solo lo nombra', () => {
    expect(proveedoresEnFaltantes('LUCAS')).toEqual(['LUCAS'])
    expect(proveedoresEnFaltantes('COLORNET')).toEqual(['COLORNET'])
  })

  it('le saca la fecha del pedido', () => {
    // La anotan al lado del nombre cada vez que piden.
    expect(proveedoresEnFaltantes('M IGLUZ   25-09-26')).toEqual(['M IGLUZ'])
    expect(proveedoresEnFaltantes('C ERDA  28-9-26')).toEqual(['C ERDA'])
  })

  it('le saca lo que hay que pagarle', () => {
    expect(proveedoresEnFaltantes('A PAGAR: 12.345,67 B / 23.456,78 B')).toEqual([])
    expect(proveedoresEnFaltantes('VALLE   A PAGAR: 12.345,67 B')).toEqual(['VALLE'])
  })

  it('no toma los saldos sueltos por nombres', () => {
    expect(proveedoresEnFaltantes('211.495 N')).toEqual([])
    expect(proveedoresEnFaltantes('12000')).toEqual([])
    expect(proveedoresEnFaltantes('0')).toEqual([])
  })

  it('separa los que vienen de a varios, en orden', () => {
    expect(proveedoresEnFaltantes('DISTRIPLUS / EMTOP')).toEqual(['DISTRIPLUS', 'EMTOP'])
    expect(proveedoresEnFaltantes('SHIMURA / SALTEX  21-9-26')).toEqual(['SHIMURA', 'SALTEX'])
  })

  it('descarta lo que es demasiado corto para reconocer a alguien', () => {
    // De los nombres cortos salen las confusiones: tres letras aparecen
    // adentro de medio catálogo.
    expect(proveedoresEnFaltantes('DOL')).toEqual([])
    expect(proveedoresEnFaltantes('N')).toEqual([])
  })

  it('aguanta una celda vacía', () => {
    expect(proveedoresEnFaltantes('')).toEqual([])
    expect(proveedoresEnFaltantes('   ')).toEqual([])
  })
})

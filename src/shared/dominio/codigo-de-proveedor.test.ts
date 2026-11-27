import { describe, expect, it } from 'vitest'
import { codigoParaMostrar, duenoDelCodigo, repartirCodigos } from './codigo-de-proveedor'

const sanitarios = { nicho: 'SANITARIOS', proveedorPrincipal: 'CERDA' }
const electrico = { nicho: 'ELECTRICIDAD', proveedorPrincipal: 'NICO' }
const deLucas = { nicho: null, proveedorPrincipal: 'LUCAS' }
const deDistriplus = { nicho: null, proveedorPrincipal: 'DISTRIPLUS' }
const cualquiera = { nicho: null, proveedorPrincipal: 'CERDA' }

describe('de quién es un código', () => {
  it('seis cifras en sanitarios es de Valle', () => {
    expect(duenoDelCodigo('412013', sanitarios)).toBe('VALLE')
  })

  it('seis cifras en electricidad es de Nico', () => {
    expect(duenoDelCodigo('130001', electrico)).toBe('NICO')
  })

  it('el mismo número es de uno o de otro según de qué sea el artículo', () => {
    expect(duenoDelCodigo('412013', sanitarios)).toBe('VALLE')
    expect(duenoDelCodigo('412013', electrico)).toBe('NICO')
    expect(duenoDelCodigo('412013', cualquiera)).toBeNull()
  })

  it('lo que empieza con ET- es de Emtop, venga de donde venga', () => {
    expect(duenoDelCodigo('ET-EMKK1181', deDistriplus)).toBe('EMTOP')
    expect(duenoDelCodigo('ET-ETCR6001', deLucas)).toBe('EMTOP')
    expect(duenoDelCodigo('ET-EASP1271', cualquiera)).toBe('EMTOP')
  })

  it('letras y números en un artículo de Lucas es de Lucas', () => {
    expect(duenoDelCodigo('GHE230', deLucas)).toBe('LUCAS')
    expect(duenoDelCodigo('NEI312', deLucas)).toBe('LUCAS')
  })

  it('pero el mismo código en un artículo de otro no se le atribuye a Lucas', () => {
    // Lucas vende de todo, así que no hay rubro que ayude: lo único que
    // decide es a quién se le compra.
    expect(duenoDelCodigo('GHE230', cualquiera)).toBeNull()
  })

  it('no le inventa dueño a un código que no entra en ninguna regla', () => {
    expect(duenoDelCodigo('01-1134', cualquiera)).toBeNull()
    expect(duenoDelCodigo('24197', sanitarios)).toBeNull() // cinco cifras, no seis
    expect(duenoDelCodigo('1234567', sanitarios)).toBeNull() // siete
  })
})

describe('repartir los códigos de un artículo', () => {
  it('cada código va con su dueño, y los que no tienen quedan en null', () => {
    const r = repartirCodigos(['412013', '01-813'], sanitarios)
    expect(r).toEqual([
      { codigo: '412013', proveedor: 'VALLE' },
      { codigo: '01-813', proveedor: null },
    ])
  })

  it('un artículo puede traer códigos de dos proveedores distintos', () => {
    const r = repartirCodigos(['ET-ETCR6001', 'GHE230'], deLucas)
    expect(r.map((c) => c.proveedor)).toEqual(['EMTOP', 'LUCAS'])
  })
})

describe('cuál código se muestra', () => {
  it('el del proveedor al que se le compra, aunque no sea el primero', () => {
    const r = codigoParaMostrar(['01-813', 'GHE230'], deLucas)
    expect(r).toBe('GHE230')
  })

  it('si ninguno es de él, muestra el primero: un código a la vista sirve igual', () => {
    expect(codigoParaMostrar(['01-813', '024197'], cualquiera)).toBe('01-813')
  })

  it('sin códigos no hay nada que mostrar', () => {
    expect(codigoParaMostrar([], deLucas)).toBeNull()
  })

  it('el de Emtop se muestra cuando se le compra a Distriplus, que es quien lo trae', () => {
    expect(codigoParaMostrar(['ET-EMKK1181'], deDistriplus)).toBe('ET-EMKK1181')
  })
})

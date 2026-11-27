import { describe, expect, it } from 'vitest'
import { leerMotivo, resumirDevoluciones, type DevolucionRegistrada } from './devoluciones'

function devolucion(parcial: Partial<DevolucionRegistrada> = {}): DevolucionRegistrada {
  return {
    id: 'r1',
    ventaNumero: 1,
    fecha: '2026-10-19T15:00:00.000Z',
    dia: '2026-10-19',
    codigoInterno: '100',
    nombre: 'LAMPARA LED 9W',
    cantidad: '1',
    importe: '892.86',
    motivo: 'FALLADO',
    detalle: 'no enciende',
    vendedor: 'mostrador1',
    proveedor: 'LUZMAR',
    anulada: false,
    ...parcial,
  }
}

describe('las cuentas de las devoluciones', () => {
  it('cuenta por motivo y suma lo que salió de la caja', () => {
    const resumen = resumirDevoluciones([
      devolucion(),
      devolucion({ id: 'r2', motivo: 'NO_LE_SIRVIO', importe: '1000.00' }),
      devolucion({ id: 'r3', importe: '107.14' }),
    ])
    expect(resumen).toEqual({ fallados: 2, noLeSirvio: 1, devuelto: '2000.00' })
  })

  it('las anuladas se ven pero no suman: no salió plata', () => {
    const resumen = resumirDevoluciones([devolucion(), devolucion({ id: 'r2', anulada: true })])
    expect(resumen).toEqual({ fallados: 1, noLeSirvio: 0, devuelto: '892.86' })
  })
})

describe('el motivo de la dirección', () => {
  it('acepta los dos motivos, escritos como sea', () => {
    expect(leerMotivo('fallado')).toBe('FALLADO')
    expect(leerMotivo('NO_LE_SIRVIO')).toBe('NO_LE_SIRVIO')
  })

  it('cualquier otra cosa es "todos"', () => {
    expect(leerMotivo('roto')).toBeNull()
    expect(leerMotivo(undefined)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { desdeQueDia, leerPeriodo, PERIODO_POR_DEFECTO } from './periodo'

describe('desde cuándo mirar el registro', () => {
  it('hoy es hoy', () => {
    expect(desdeQueDia('HOY', '2026-10-08')).toBe('2026-10-08')
  })

  it('siete días son hoy y los seis de atrás', () => {
    expect(desdeQueDia('SEMANA', '2026-10-08')).toBe('2026-10-02')
  })

  it('siete días cruzando el cambio de mes', () => {
    expect(desdeQueDia('SEMANA', '2026-10-03')).toBe('2026-09-27')
  })

  it('siete días cruzando el cambio de año', () => {
    expect(desdeQueDia('SEMANA', '2027-01-03')).toBe('2026-12-28')
  })

  it('el mes arranca el primero, no treinta días atrás', () => {
    // La pregunta que contesta es cuánto se facturó en el mes, y esa se
    // corta el día primero.
    expect(desdeQueDia('MES', '2026-10-08')).toBe('2026-10-01')
    expect(desdeQueDia('MES', '2026-10-01')).toBe('2026-10-01')
  })

  it('todo no tiene corte', () => {
    expect(desdeQueDia('TODO', '2026-10-08')).toBeNull()
  })

  it('aguanta el 29 de febrero de un año bisiesto', () => {
    expect(desdeQueDia('SEMANA', '2028-03-02')).toBe('2028-02-25')
  })
})

describe('lo que llega por la dirección', () => {
  it('lee el período escrito de cualquier forma', () => {
    expect(leerPeriodo('semana')).toBe('SEMANA')
    expect(leerPeriodo('MES')).toBe('MES')
  })

  it('cualquier cosa cae en el de siempre, que es hoy', () => {
    for (const basura of ['', null, undefined, 'cualquiera', 'DROP TABLE']) {
      expect(leerPeriodo(basura)).toBe(PERIODO_POR_DEFECTO)
    }
    expect(PERIODO_POR_DEFECTO).toBe('HOY')
  })
})

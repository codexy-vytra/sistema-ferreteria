import { describe, expect, it } from 'vitest'
import {
  ESTADOS_FALTANTE,
  estadosPosiblesDesde,
  estaAbierto,
  etiquetaDeEstado,
  sePuedePasarA,
} from './estado'

describe('el recorrido de un faltante', () => {
  it('lo que se anota arranca por pedir y se puede pedir o marcar recibido', () => {
    expect(sePuedePasarA('PENDIENTE', 'PEDIDO')).toBe(true)
    expect(sePuedePasarA('PENDIENTE', 'RECIBIDO')).toBe(true)
  })

  it('deja volver atrás, porque en el mostrador se marca de más', () => {
    expect(sePuedePasarA('PEDIDO', 'PENDIENTE')).toBe(true)
    expect(sePuedePasarA('RECIBIDO', 'PEDIDO')).toBe(true)
  })

  it('no resucita lo cancelado: para eso se anota de nuevo', () => {
    expect(estadosPosiblesDesde('CANCELADO')).toEqual([])
    expect(sePuedePasarA('CANCELADO', 'PENDIENTE')).toBe(false)
  })

  it('nunca ofrece pasar al estado en el que ya está', () => {
    for (const estado of ESTADOS_FALTANTE) {
      expect(estadosPosiblesDesde(estado)).not.toContain(estado)
    }
  })

  it('está abierto lo que todavía hay que comprar', () => {
    expect(ESTADOS_FALTANTE.filter(estaAbierto)).toEqual(['PENDIENTE', 'PEDIDO'])
  })

  it('todos los estados tienen una etiqueta en castellano', () => {
    for (const estado of ESTADOS_FALTANTE) {
      expect(etiquetaDeEstado(estado)).not.toBe('')
      expect(etiquetaDeEstado(estado)).not.toBe(estado)
    }
  })
})

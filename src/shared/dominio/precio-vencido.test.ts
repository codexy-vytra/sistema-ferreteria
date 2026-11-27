import { describe, expect, it } from 'vitest'
import { DIAS_PARA_VENCER, precioVencido } from './precio-vencido'

const AHORA = new Date('2026-10-07T12:00:00Z')
const haceDias = (n: number) => new Date(AHORA.getTime() - n * 24 * 60 * 60 * 1000)

describe('cuándo un precio dejó de ser confiable', () => {
  it('al mes, está vencido', () => {
    expect(precioVencido(haceDias(DIAS_PARA_VENCER), AHORA)).toBe(true)
  })

  it('un día antes, todavía no', () => {
    expect(precioVencido(haceDias(DIAS_PARA_VENCER - 1), AHORA)).toBe(false)
  })

  it('el de hoy, por supuesto que no', () => {
    expect(precioVencido(AHORA, AHORA)).toBe(false)
  })

  it('el de hace tres meses, sí', () => {
    expect(precioVencido(haceDias(92), AHORA)).toBe(true)
  })

  it('sin fecha NO está vencido', () => {
    // No saber cuándo cambió no es lo mismo que saber que es viejo. Pintando
    // de rojo media lista por un dato que falta, el rojo deja de significar
    // algo.
    expect(precioVencido(null, AHORA)).toBe(false)
  })

  it('con una fecha que no se entiende, tampoco', () => {
    expect(precioVencido('cualquier cosa', AHORA)).toBe(false)
  })

  it('acepta la fecha como texto, que es como viaja en el snapshot', () => {
    expect(precioVencido(haceDias(60).toISOString(), AHORA)).toBe(true)
    expect(precioVencido(haceDias(2).toISOString(), AHORA)).toBe(false)
  })

  it('una fecha futura no está vencida', () => {
    // Pasa con un precio cargado con la fecha mal tipeada.
    expect(precioVencido(haceDias(-5), AHORA)).toBe(false)
  })
})

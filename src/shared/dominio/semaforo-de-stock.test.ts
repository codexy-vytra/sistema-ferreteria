import { describe, expect, it } from 'vitest'
import { estadoDelStock, recienCruzaElMinimo } from './semaforo-de-stock'

const con = (stock: number, stockMinimo = 0, controlaStock = true) => ({
  stock,
  stockMinimo,
  controlaStock,
})

describe('el estado del stock', () => {
  it('lo que no se cuenta no tiene estado', () => {
    // El cable por metro no se cuenta por unidad: mostrarle un cero al
    // vendedor le haría decir que no hay cuando hay un rollo entero.
    expect(estadoDelStock(con(0, 0, false))).toBe('sin-control')
  })

  it('en cero está agotado', () => {
    expect(estadoDelStock(con(0))).toBe('agotado')
  })

  it('en negativo también: alguien vendió de más', () => {
    expect(estadoDelStock(con(-2))).toBe('agotado')
  })

  it('justo en el mínimo ya hay que pedir', () => {
    // Si el mínimo son veinte bolsas, el momento de anotarlas es cuando
    // quedan veinte, no cuando quedan diecinueve.
    expect(estadoDelStock(con(20, 20))).toBe('a-pedir')
  })

  it('por debajo del mínimo, también', () => {
    expect(estadoDelStock(con(19, 20))).toBe('a-pedir')
  })

  it('por encima está normal', () => {
    expect(estadoDelStock(con(21, 20))).toBe('normal')
  })

  it('sin mínimo propio, avisa cuando queda la última', () => {
    // Casi todos los artículos tienen el mínimo en cero mientras el stock se
    // carga. Con cero nada avisaría nunca.
    expect(estadoDelStock(con(1, 0))).toBe('a-pedir')
    expect(estadoDelStock(con(2, 0))).toBe('normal')
  })
})

describe('cuándo anotar el faltante solo', () => {
  it('la venta que lo deja en el mínimo anota', () => {
    expect(recienCruzaElMinimo(con(22, 20), 20)).toBe(true)
  })

  it('la venta siguiente ya no, que si no anota todos los días', () => {
    expect(recienCruzaElMinimo(con(20, 20), 18)).toBe(false)
  })

  it('una venta que no llega al mínimo no anota', () => {
    expect(recienCruzaElMinimo(con(50, 20), 40)).toBe(false)
  })

  it('lo que no se cuenta nunca anota', () => {
    expect(recienCruzaElMinimo(con(50, 20, false), 0)).toBe(false)
  })

  it('quedarse en cero anota', () => {
    expect(recienCruzaElMinimo(con(3, 0), 0)).toBe(true)
  })
})

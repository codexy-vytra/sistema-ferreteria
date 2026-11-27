import { describe, expect, it } from 'vitest'
import { agruparPorDia, resumirVentas, type VentaDelRegistro } from './registro'
import type { MedioPago } from './medios-pago'

let n = 0
function venta(
  dia: string,
  medio: MedioPago,
  total: string,
  anulada = false,
): VentaDelRegistro {
  n++
  return {
    id: `v${n}`,
    numero: n,
    dia,
    fecha: `${dia}T15:00:00.000Z`,
    medio,
    total,
    anulada,
    vendedor: 'admin',
    renglones: 1,
  }
}

describe('las cuatro cuentas de arriba', () => {
  it('suma el total, el efectivo y lo electrónico', () => {
    const resumen = resumirVentas([
      venta('2026-10-07', 'EFECTIVO', '1000.00'),
      venta('2026-10-07', 'MERCADO_PAGO', '2500.50'),
      venta('2026-10-07', 'TARJETA_DEBITO', '499.50'),
      venta('2026-10-07', 'EFECTIVO', '250.00'),
    ])

    expect(resumen).toEqual({
      total: '4250.00',
      efectivo: '1250.00',
      electronico: '3000.00',
      cantidad: 4,
    })
  })

  it('una venta anulada no se facturó: no suma en ninguna cuenta', () => {
    const resumen = resumirVentas([
      venta('2026-10-07', 'EFECTIVO', '1000.00'),
      venta('2026-10-07', 'EFECTIVO', '9999.99', true),
    ])

    expect(resumen.total).toBe('1000.00')
    expect(resumen.efectivo).toBe('1000.00')
    expect(resumen.cantidad).toBe(1)
  })

  it('la transferencia suma al total y a ninguna de las dos cajas', () => {
    // Entra entera y al instante, pero no es plata en el cajón. Inflar una de
    // las dos cajas con ella haría que el cierre no cierre.
    const resumen = resumirVentas([venta('2026-10-07', 'TRANSFERENCIA', '800.00')])

    expect(resumen.total).toBe('800.00')
    expect(resumen.efectivo).toBe('0.00')
    expect(resumen.electronico).toBe('0.00')
  })

  it('sin ventas, todo en cero y no en vacío', () => {
    expect(resumirVentas([])).toEqual({
      total: '0.00',
      efectivo: '0.00',
      electronico: '0.00',
      cantidad: 0,
    })
  })

  it('no pierde centavos sumando de a muchas', () => {
    // El bug clásico: con números, sumar cien veces 0,10 no da 10.
    const muchas = Array.from({ length: 100 }, () => venta('2026-10-07', 'EFECTIVO', '0.10'))
    expect(resumirVentas(muchas).total).toBe('10.00')
  })
})

describe('el registro partido por día', () => {
  it('separa un día del otro', () => {
    const dias = agruparPorDia([
      venta('2026-10-07', 'EFECTIVO', '100.00'),
      venta('2026-10-07', 'EFECTIVO', '200.00'),
      venta('2026-10-06', 'EFECTIVO', '50.00'),
    ])

    expect(dias.map((d) => [d.dia, d.cantidad, d.total])).toEqual([
      ['2026-10-07', 2, '300.00'],
      ['2026-10-06', 1, '50.00'],
    ])
  })

  it('respeta el orden en que llegan: lo de hoy arriba', () => {
    const dias = agruparPorDia([
      venta('2026-10-07', 'EFECTIVO', '100.00'),
      venta('2026-10-05', 'EFECTIVO', '100.00'),
      venta('2026-10-06', 'EFECTIVO', '100.00'),
    ])

    expect(dias.map((d) => d.dia)).toEqual(['2026-10-07', '2026-10-05', '2026-10-06'])
  })

  it('el total del día tampoco cuenta las anuladas', () => {
    const dias = agruparPorDia([
      venta('2026-10-07', 'EFECTIVO', '100.00'),
      venta('2026-10-07', 'EFECTIVO', '900.00', true),
    ])

    expect(dias[0]!.total).toBe('100.00')
    expect(dias[0]!.cantidad).toBe(1)
    // Pero la anulada se sigue viendo: borrarla del listado sería esconder
    // que pasó algo.
    expect(dias[0]!.ventas).toHaveLength(2)
  })

  it('sin ventas, ningún día', () => {
    expect(agruparPorDia([])).toEqual([])
  })
})

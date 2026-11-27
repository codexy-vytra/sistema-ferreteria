import { describe, expect, it } from 'vitest'
import { Dinero } from '@/shared/dominio/dinero'
import {
  armarCobro,
  calcularVuelto,
  motivoParaNoCobrar,
  redondeoDelCobro,
  totalACobrar,
} from './cobro'
import { etiquetaDeMedio, listaSegunMedio, MEDIOS_PAGO, pideVuelto } from './medios-pago'
import type { ItemCarrito } from './carrito'

function item(parcial: Partial<ItemCarrito> = {}): ItemCarrito {
  return {
    codigoInterno: 'A1',
    nombre: 'CAÑO EPOXI 1/2',
    medida: '1/2',
    cantidad: 1,
    precioEfectivo: '1000.00',
    precioLista: '1120.00',
    ...parcial,
  }
}

describe('qué lista de precios cobra cada medio de pago', () => {
  it('efectivo y transferencia van al precio de contado', () => {
    expect(listaSegunMedio('EFECTIVO')).toBe('EFECTIVO')
    expect(listaSegunMedio('TRANSFERENCIA')).toBe('EFECTIVO')
  })

  it('las tarjetas y Mercado Pago van al precio de lista', () => {
    expect(listaSegunMedio('TARJETA_DEBITO')).toBe('LISTA')
    expect(listaSegunMedio('TARJETA_CREDITO')).toBe('LISTA')
    expect(listaSegunMedio('MERCADO_PAGO')).toBe('LISTA')
  })

  it('todos los medios tienen etiqueta y una sola lista asignada', () => {
    for (const medio of MEDIOS_PAGO) {
      expect(etiquetaDeMedio(medio)).not.toBe('')
      expect(['EFECTIVO', 'LISTA']).toContain(listaSegunMedio(medio))
    }
  })

  it('solo el efectivo pide saber con cuánto paga el cliente', () => {
    expect(pideVuelto('EFECTIVO')).toBe(true)
    expect(MEDIOS_PAGO.filter(pideVuelto)).toEqual(['EFECTIVO'])
  })
})

describe('armar el cobro', () => {
  it('cobra el precio de contado cuando paga en efectivo', () => {
    const cobro = armarCobro([item({ cantidad: 3 })], 'EFECTIVO')

    expect(cobro.lineas[0]?.precioUnitario.aString()).toBe('1000.00')
    expect(cobro.total.aString()).toBe('3000.00')
  })

  it('cobra el precio de lista cuando paga con tarjeta', () => {
    const cobro = armarCobro([item({ cantidad: 3 })], 'TARJETA_CREDITO')

    expect(cobro.lineas[0]?.precioUnitario.aString()).toBe('1120.00')
    expect(cobro.total.aString()).toBe('3360.00')
  })

  it('guarda siempre el precio de lista como referencia, se cobre el que se cobre', () => {
    const efectivo = armarCobro([item()], 'EFECTIVO')
    const tarjeta = armarCobro([item()], 'TARJETA_DEBITO')

    expect(efectivo.lineas[0]?.precioListaSnap.aString()).toBe('1120.00')
    expect(tarjeta.lineas[0]?.precioListaSnap.aString()).toBe('1120.00')
  })

  it('el total es la suma de los subtotales YA redondeados, para que el ticket cierre', () => {
    // Tres renglones de $0,335: cada subtotal redondea a $0,34 y el total es
    // $1,02. Redondeando la suma ($1,005) daría $1,01 y el ticket no cerraría
    // contra lo que el cliente ve renglón por renglón.
    const items = [
      item({ codigoInterno: 'A', cantidad: 1, precioEfectivo: '0.335' }),
      item({ codigoInterno: 'B', cantidad: 1, precioEfectivo: '0.335' }),
      item({ codigoInterno: 'C', cantidad: 1, precioEfectivo: '0.335' }),
    ]

    const cobro = armarCobro(items, 'EFECTIVO')

    expect(cobro.lineas.map((l) => l.subtotal.aString())).toEqual(['0.34', '0.34', '0.34'])
    expect(cobro.total.aString()).toBe('1.02')
  })

  it('maneja cantidades fraccionarias, como los metros de cable', () => {
    const cobro = armarCobro([item({ cantidad: 2.5, precioEfectivo: '1234.56' })], 'EFECTIVO')

    expect(cobro.total.aString()).toBe('3086.40')
  })

  it('un carrito vacío da cero', () => {
    expect(armarCobro([], 'EFECTIVO').total.aString()).toBe('0.00')
  })
})

describe('el vuelto', () => {
  it('es la diferencia entre lo recibido y el total', () => {
    const vuelto = calcularVuelto(Dinero.desde('3000.00'), Dinero.desde('5000.00'))
    expect(vuelto?.aString()).toBe('2000.00')
  })

  it('es cero cuando el cliente paga justo', () => {
    const vuelto = calcularVuelto(Dinero.desde('3000.00'), Dinero.desde('3000.00'))
    expect(vuelto?.aString()).toBe('0.00')
  })

  it('es null cuando lo recibido no alcanza, que no es lo mismo que cero', () => {
    expect(calcularVuelto(Dinero.desde('3000.00'), Dinero.desde('2999.99'))).toBeNull()
  })
})

describe('cuándo no se puede cobrar', () => {
  const ok = { items: [item()], medio: 'EFECTIVO' as const, recibido: null }

  it('se puede cobrar un carrito con algo adentro', () => {
    expect(motivoParaNoCobrar(ok)).toBeNull()
  })

  it('no se cobra un carrito vacío', () => {
    expect(motivoParaNoCobrar({ ...ok, items: [] })).toMatch(/vacío/)
  })

  it('no se cobra un total de cero', () => {
    const gratis = [item({ precioEfectivo: '0.00' })]
    expect(motivoParaNoCobrar({ ...ok, items: gratis })).toMatch(/cero/)
  })

  it('no se cobra a cuenta corriente mientras no haya clientes cargados', () => {
    expect(motivoParaNoCobrar({ ...ok, medio: 'CUENTA_CORRIENTE' })).toMatch(/cuenta corriente/i)
  })

  it('no se cobra en efectivo si lo recibido es menos que el total', () => {
    const corto = { ...ok, recibido: Dinero.desde('999.99') }
    expect(motivoParaNoCobrar(corto)).toMatch(/menos que lo que se cobra/)
  })

  it('se puede cobrar en efectivo sin anotar con cuánto paga: no todos piden vuelto', () => {
    expect(motivoParaNoCobrar({ ...ok, recibido: null })).toBeNull()
  })

  it('lo recibido no importa si no paga en efectivo', () => {
    const transferencia = { ...ok, medio: 'TRANSFERENCIA' as const, recibido: Dinero.desde('1') }
    expect(motivoParaNoCobrar(transferencia)).toBeNull()
  })
})

describe('el redondeo del mostrador', () => {
  // El precio calculado casi nunca es el que entra a la caja: "17.190" se
  // cobra 18.000 porque no hay cambio. Si eso se arregla de memoria al
  // cerrar la caja, la caja nunca da.

  const carrito = [
    {
      codigoInterno: 'A1',
      nombre: 'CAÑO',
      medida: null,
      cantidad: 1,
      precioEfectivo: '17190.00',
      precioLista: '19000.00',
    },
  ]

  it('sin nada escrito se cobra lo calculado', () => {
    const calculado = Dinero.desde('17190.00')
    expect(totalACobrar(calculado, null).aString()).toBe('17190.00')
    expect(redondeoDelCobro(calculado, null).aString()).toBe('0.00')
  })

  it('lo escrito manda, y la diferencia queda anotada', () => {
    const calculado = Dinero.desde('17190.00')
    const cobrado = Dinero.desde('18000.00')
    expect(totalACobrar(calculado, cobrado).aString()).toBe('18000.00')
    expect(redondeoDelCobro(calculado, cobrado).aString()).toBe('810.00')
  })

  it('cobrar justo lo calculado no es redondeo', () => {
    const calculado = Dinero.desde('17190.00')
    expect(redondeoDelCobro(calculado, Dinero.desde('17190.00')).aString()).toBe('0.00')
  })

  it('deja cobrar de menos: también se redondea para abajo', () => {
    // 92.036,10 se cobra 92.000 porque esos seis pesos no los quiere nadie.
    const motivo = motivoParaNoCobrar({
      items: carrito,
      medio: 'EFECTIVO',
      recibido: null,
      cobrado: Dinero.desde('17000.00'),
    })
    expect(motivo).toBeNull()
  })

  it('el redondeo para abajo queda anotado en negativo', () => {
    const calculado = Dinero.desde('17190.00')
    expect(redondeoDelCobro(calculado, Dinero.desde('17000.00')).aString()).toBe('-190.00')
  })

  it('deja cobrar de más', () => {
    const motivo = motivoParaNoCobrar({
      items: carrito,
      medio: 'EFECTIVO',
      recibido: null,
      cobrado: Dinero.desde('18000.00'),
    })
    expect(motivo).toBeNull()
  })

  it('el vuelto se calcula contra lo cobrado, no contra lo calculado', () => {
    // Se cobra 18.000 y paga con 20.000: el vuelto son 2.000, no 2.810.
    const vuelto = calcularVuelto(Dinero.desde('18000.00'), Dinero.desde('20000.00'))
    expect(vuelto?.aString()).toBe('2000.00')
  })

  it('lo recibido tiene que alcanzar para lo COBRADO', () => {
    // Paga con 17.500, que alcanza para los 17.190 calculados pero no para
    // los 18.000 que se cobran.
    const motivo = motivoParaNoCobrar({
      items: carrito,
      medio: 'EFECTIVO',
      recibido: Dinero.desde('17500.00'),
      cobrado: Dinero.desde('18000.00'),
    })
    expect(motivo).toBe('Lo que recibiste es menos que lo que se cobra.')
  })
})

describe('devoluciones', () => {
  const devuelto = (motivo: 'FALLADO' | 'NO_LE_SIRVIO', detalle = 'no enciende') =>
    item({ codigoInterno: 'D1', cantidad: -1, devolucion: { motivo, detalle } })

  it('un total negativo se puede registrar: es plata que se devuelve', () => {
    const items = [devuelto('FALLADO')]
    expect(motivoParaNoCobrar({ items, medio: 'EFECTIVO', recibido: null })).toBeNull()
    expect(armarCobro(items, 'EFECTIVO').total.aString()).toBe('-1000.00')
  })

  it('un cambio por algo del mismo precio da cero, y también se registra', () => {
    const items = [devuelto('NO_LE_SIRVIO', ''), item()]
    expect(motivoParaNoCobrar({ items, medio: 'EFECTIVO', recibido: null })).toBeNull()
  })

  it('sin devoluciones, un total en cero sigue sin poder cobrarse', () => {
    const items = [item({ precioEfectivo: '0.00' })]
    expect(motivoParaNoCobrar({ items, medio: 'EFECTIVO', recibido: null })).toMatch(/cero/)
  })

  it('un renglón negativo sin motivo no se sabe si vuelve al estante', () => {
    const items = [item({ cantidad: -1 })]
    expect(motivoParaNoCobrar({ items, medio: 'EFECTIVO', recibido: null })).toMatch(
      /por qué se devuelve/,
    )
  })

  it('lo fallado tiene que decir qué tiene', () => {
    const items = [devuelto('FALLADO', '  ')]
    expect(motivoParaNoCobrar({ items, medio: 'EFECTIVO', recibido: null })).toMatch(/qué tiene/)
  })

  it('lo que no le sirvió no necesita explicación', () => {
    const items = [devuelto('NO_LE_SIRVIO', '')]
    expect(motivoParaNoCobrar({ items, medio: 'EFECTIVO', recibido: null })).toBeNull()
  })

  it('al devolver no se redondea: se devuelve lo que se cobró', () => {
    const items = [devuelto('FALLADO')]
    expect(
      motivoParaNoCobrar({
        items,
        medio: 'EFECTIVO',
        recibido: null,
        cobrado: Dinero.desde('1000'),
      }),
    ).toMatch(/redondeo/)
  })

  it('en una devolución no hay vuelto', () => {
    expect(calcularVuelto(Dinero.desde('-1000'), Dinero.desde('2000'))).toBeNull()
  })
})

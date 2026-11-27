import { describe, expect, it } from 'vitest'
import {
  agregar,
  calcularTotales,
  cambiarCantidad,
  claveDelRenglon,
  marcarComoDevolucion,
  normalizarCantidad,
  quitar,
  subtotal,
  vaciar,
  type ItemCarrito,
  type ProductoParaCarrito,
} from './carrito'

const lampara: ProductoParaCarrito = {
  codigoInterno: '100',
  nombre: 'LAMPARA BULBO LED 9W',
  medida: '9W',
  precioEfectivo: '892.86',
  precioLista: '1000.00',
}

const cano: ProductoParaCarrito = {
  codigoInterno: '200',
  nombre: 'CAÑO EPOXI 1/2',
  medida: '1/2',
  precioEfectivo: '1785.71',
  precioLista: '2000.00',
}

describe('carrito', () => {
  describe('agregar', () => {
    it('agrega un producto con su cantidad', () => {
      const c = agregar([], lampara, 3)
      expect(c).toHaveLength(1)
      expect(c[0]).toMatchObject({ codigoInterno: '100', cantidad: 3 })
    })

    it('congela los precios al agregar', () => {
      const c = agregar([], lampara, 1)
      expect(c[0]?.precioEfectivo).toBe('892.86')
      expect(c[0]?.precioLista).toBe('1000.00')
    })

    it('SUMA a la cantidad si el producto ya estaba', () => {
      // Agregar dos veces el mismo tornillo son cuatro tornillos, no dos
      // renglones de dos.
      let c = agregar([], lampara, 2)
      c = agregar(c, lampara, 2)
      expect(c).toHaveLength(1)
      expect(c[0]?.cantidad).toBe(4)
    })

    it('mantiene separados dos productos distintos', () => {
      let c = agregar([], lampara, 1)
      c = agregar(c, cano, 1)
      expect(c).toHaveLength(2)
    })

    it('agregar cero no hace nada', () => {
      expect(agregar([], lampara, 0)).toEqual([])
    })

    it('no muta el carrito original', () => {
      const original: ItemCarrito[] = []
      agregar(original, lampara, 1)
      expect(original).toHaveLength(0)
    })
  })

  describe('cambiar la cantidad', () => {
    it('la reemplaza, no la suma', () => {
      const c = cambiarCantidad(agregar([], lampara, 3), '100', 10)
      expect(c[0]?.cantidad).toBe(10)
    })

    it('en cero saca el renglón', () => {
      expect(cambiarCantidad(agregar([], lampara, 3), '100', 0)).toEqual([])
    })

    it('en negativo también lo saca, en vez de dejar una cantidad imposible', () => {
      expect(cambiarCantidad(agregar([], lampara, 3), '100', -5)).toEqual([])
    })

    it('no toca los otros renglones', () => {
      let c = agregar([], lampara, 1)
      c = agregar(c, cano, 7)
      c = cambiarCantidad(c, '100', 4)
      expect(c.find((i) => i.codigoInterno === '200')?.cantidad).toBe(7)
    })
  })

  describe('quitar y vaciar', () => {
    it('quita un renglón', () => {
      const c = quitar(agregar(agregar([], lampara, 1), cano, 1), '100')
      expect(c.map((i) => i.codigoInterno)).toEqual(['200'])
    })

    it('quitar algo que no está no rompe', () => {
      const c = agregar([], lampara, 1)
      expect(quitar(c, 'NO-ESTA')).toHaveLength(1)
    })

    it('vaciar deja el carrito en cero', () => {
      expect(vaciar()).toEqual([])
    })
  })

  describe('subtotales', () => {
    it('multiplica precio por cantidad', () => {
      const c = agregar([], lampara, 3)
      expect(subtotal(c[0]!).aString()).toBe('2678.58')
    })

    it('puede calcularse con el precio de lista', () => {
      const c = agregar([], lampara, 3)
      expect(subtotal(c[0]!, true).aString()).toBe('3000.00')
    })

    it('soporta cantidades fraccionadas, como los metros de cable', () => {
      const c = agregar([], { ...cano, precioEfectivo: '1000.00' }, 2.5)
      expect(subtotal(c[0]!).aString()).toBe('2500.00')
    })
  })

  describe('totales', () => {
    it('un carrito vacío da todo en cero', () => {
      const t = calcularTotales([])
      expect(t.renglones).toBe(0)
      expect(t.unidades).toBe(0)
      expect(t.totalEfectivo.aString()).toBe('0.00')
    })

    it('suma los renglones', () => {
      let c = agregar([], lampara, 3) // 2678,58 efectivo / 3000 lista
      c = agregar(c, cano, 2) // 3571,42 efectivo / 4000 lista

      const t = calcularTotales(c)
      expect(t.renglones).toBe(2)
      expect(t.unidades).toBe(5)
      expect(t.totalEfectivo.aString()).toBe('6250.00')
      expect(t.totalLista.aString()).toBe('7000.00')
      expect(t.ahorroEfectivo.aString()).toBe('750.00')
    })

    it('el total es la suma de los subtotales YA redondeados', () => {
      // Es lo que hace que el ticket cierre: el cliente paga la suma de lo que
      // ve renglón por renglón, no un número calculado por otro camino.
      const caro = { ...lampara, precioEfectivo: '10.005', precioLista: '10.005' }
      let c = agregar([], caro, 1)
      c = agregar(c, { ...cano, precioEfectivo: '10.005', precioLista: '10.005' }, 1)
      c = agregar(
        c,
        { ...cano, codigoInterno: '300', precioEfectivo: '10.005', precioLista: '10.005' },
        1,
      )

      // Cada renglón redondea a 10,01 y el total da 30,03.
      // Redondeando la suma daría 30,02: un peso de diferencia.
      expect(calcularTotales(c).totalEfectivo.aString()).toBe('30.03')
    })

    it('calcula una venta real de mostrador', () => {
      // Una válvula de mochila y quince tarugos.
      let c = agregar(
        [],
        { ...lampara, codigoInterno: 'V', precioEfectivo: '15000.00', precioLista: '15000.00' },
        1,
      )
      c = agregar(
        c,
        { ...cano, codigoInterno: 'T', precioEfectivo: '100.00', precioLista: '110.00' },
        15,
      )

      const t = calcularTotales(c)
      expect(t.totalEfectivo.aString()).toBe('16500.00')
      expect(t.totalLista.aString()).toBe('16650.00')
    })
  })

  describe('normalizarCantidad', () => {
    it('redondea a tres decimales, por los metros y los kilos', () => {
      expect(normalizarCantidad(2.5)).toBe(2.5)
      expect(normalizarCantidad(1.23456)).toBe(1.235)
    })

    it('lo negativo y el cero quedan en cero', () => {
      expect(normalizarCantidad(-3)).toBe(0)
      expect(normalizarCantidad(0)).toBe(0)
    })

    it('lo que no es un número queda en cero', () => {
      expect(normalizarCantidad(NaN)).toBe(0)
      expect(normalizarCantidad(Infinity)).toBe(0)
    })

    it('tiene un tope: más que eso es un dedazo', () => {
      expect(normalizarCantidad(10_000_000)).toBe(99_999)
    })
  })
})

describe('devoluciones', () => {
  const fallado = { motivo: 'FALLADO' as const, detalle: 'no enciende' }

  it('marcar un renglón lo pasa a negativo, con su motivo', () => {
    const c = marcarComoDevolucion(agregar([], lampara, 2), '100', fallado)
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ cantidad: -2, devolucion: fallado })
    expect(subtotal(c[0]!).aString()).toBe('-1785.72')
  })

  it('el total queda negativo: es plata que sale', () => {
    const c = marcarComoDevolucion(agregar([], lampara, 1), '100', fallado)
    expect(calcularTotales(c).totalEfectivo.aString()).toBe('-892.86')
  })

  it('un cambio por el mismo artículo son dos renglones: uno sale y otro entra', () => {
    let c = marcarComoDevolucion(agregar([], lampara, 1), '100', fallado)
    c = agregar(c, lampara, 1)
    expect(c).toHaveLength(2)
    expect(c.map((i) => i.cantidad).sort()).toEqual([-1, 1])
    expect(calcularTotales(c).totalEfectivo.aString()).toBe('0.00')
  })

  it('el contador dice cuántas, y el signo lo pone el renglón', () => {
    const c = marcarComoDevolucion(agregar([], lampara, 1), '100', fallado)
    const clave = claveDelRenglon(c[0]!)
    expect(cambiarCantidad(c, clave, 3)[0]?.cantidad).toBe(-3)
    expect(cambiarCantidad(c, clave, 0)).toHaveLength(0)
  })

  it('volver a marcar el mismo artículo suma a la devolución que ya estaba', () => {
    let c = marcarComoDevolucion(agregar([], lampara, 1), '100', fallado)
    c = agregar(c, lampara, 2)
    c = marcarComoDevolucion(c, '100', { motivo: 'NO_LE_SIRVIO', detalle: '' })
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ cantidad: -3, devolucion: { motivo: 'NO_LE_SIRVIO' } })
  })

  it('quitar una devolución no se lleva el renglón que se vende', () => {
    let c = marcarComoDevolucion(agregar([], lampara, 1), '100', fallado)
    c = agregar(c, lampara, 1)
    c = quitar(c, claveDelRenglon(c.find((i) => i.devolucion)!))
    expect(c).toEqual([expect.objectContaining({ cantidad: 1, codigoInterno: '100' })])
  })
})

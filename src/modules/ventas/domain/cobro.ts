import { Dinero, sumarDinero } from '@/shared/dominio/dinero'
import { subtotal, type Devolucion, type ItemCarrito } from './carrito'
import { listaSegunMedio, pideVuelto, requiereCliente, type MedioPago } from './medios-pago'

/**
 * El cobro de una venta: qué se cobra por cada renglón y cuánto da el total.
 *
 * Es una función pura y la usan los DOS lados. La pantalla la llama para
 * mostrar el total mientras el vendedor elige el medio de pago, y el servidor
 * la vuelve a llamar sobre lo que le mandaron antes de grabar.
 *
 * Que sea la misma función no es por ahorrar líneas: es lo que garantiza que el
 * número que vio el cliente en la pantalla y el que queda en la base sean el
 * mismo. Dos implementaciones de la misma cuenta terminan, tarde o temprano,
 * dando resultados distintos.
 *
 * El servidor igual recalcula en vez de creerle al navegador: el total que
 * manda el cliente no se guarda nunca.
 */

/** Un renglón ya valorizado, listo para grabarse como `ItemVenta`. */
export interface LineaCobrada {
  codigoInterno: string
  nombre: string
  cantidad: number
  /** El precio que se le cobra al cliente, según el medio de pago. */
  precioUnitario: Dinero
  /** El de lista, como referencia. Si se cobró el de lista, son el mismo. */
  precioListaSnap: Dinero
  subtotal: Dinero
  /** Si es algo que el cliente devuelve, por qué. La cantidad va negativa. */
  devolucion: Devolucion | null
}

export interface Cobro {
  lineas: LineaCobrada[]
  /** Suma de los subtotales ya redondeados. */
  subtotal: Dinero
  total: Dinero
}

/**
 * Valoriza el carrito según el medio de pago.
 *
 * El total es la suma de los subtotales YA REDONDEADOS, no el redondeo de la
 * suma. Es lo que hace que el ticket cierre: el cliente paga la suma de lo que
 * ve en cada renglón.
 */
export function armarCobro(items: readonly ItemCarrito[], medio: MedioPago): Cobro {
  const aPrecioDeLista = listaSegunMedio(medio) === 'LISTA'

  const lineas = items.map<LineaCobrada>((item) => ({
    codigoInterno: item.codigoInterno,
    nombre: item.nombre,
    cantidad: item.cantidad,
    precioUnitario: Dinero.desde(aPrecioDeLista ? item.precioLista : item.precioEfectivo),
    precioListaSnap: Dinero.desde(item.precioLista),
    subtotal: subtotal(item, aPrecioDeLista),
    devolucion: item.devolucion ?? null,
  }))

  const suma = sumarDinero(lineas.map((l) => l.subtotal))

  // Hoy no hay descuentos por venta, así que total y subtotal coinciden. Se
  // devuelven los dos igual: cuando entren los descuentos, el que cambia es el
  // total y nada de lo que ya usa `subtotal` tiene que enterarse.
  return { lineas, subtotal: suma, total: suma }
}

/**
 * Lo que se le cobra, que puede no ser lo que suman los renglones.
 *
 * En el mostrador el precio calculado casi nunca es el que entra a la caja:
 * "17.190" se cobra 18.000 porque no hay cambio para devolver, o se deja en
 * 17.200 para no juntar monedas. La plata que entra tiene que ser la que
 * queda registrada, así que lo cobrado es un dato propio y no un ajuste que
 * se hace de memoria al cerrar la caja.
 *
 * `null` es "se cobra justo lo calculado", que es el caso de siempre.
 */
export function totalACobrar(calculado: Dinero, cobrado: Dinero | null): Dinero {
  return cobrado ?? calculado
}

/**
 * Cuánto se redondeó: lo cobrado menos lo calculado.
 *
 * Puede dar negativo. En el mostrador se redondea para los dos lados: un
 * total de 17.190 se cobra 18.000 porque no hay cambio, y uno de 92.036,10
 * se cobra 92.000 porque los seis pesos no los quiere nadie.
 */
export function redondeoDelCobro(calculado: Dinero, cobrado: Dinero | null): Dinero {
  if (cobrado === null) return Dinero.cero()
  return cobrado.restar(calculado).redondearAPrecio()
}

/**
 * El vuelto. `null` cuando lo recibido no alcanza, que no es lo mismo que cero.
 *
 * Se devuelve `null` en vez de un número negativo para que la pantalla no tenga
 * que acordarse de mirarle el signo a un importe antes de mostrarlo.
 */
export function calcularVuelto(total: Dinero, recibido: Dinero): Dinero | null {
  // En una devolución la plata sale: no hay "con cuánto paga" ni vuelto.
  if (!total.esPositivo()) return null
  if (recibido.esMenorQue(total)) return null
  return recibido.restar(total).redondearAPrecio()
}

export interface DatosCobro {
  items: readonly ItemCarrito[]
  medio: MedioPago
  /** Con cuánto paga el cliente. Solo se usa en efectivo. */
  recibido: Dinero | null
  /** Lo que se cobra, si no es lo calculado. Ver `totalACobrar`. */
  cobrado?: Dinero | null
}

/**
 * Qué impide cobrar. Devuelve el motivo, o `null` si se puede.
 *
 * Es un solo motivo y no una lista: en el mostrador, con un cliente enfrente,
 * una frase que diga qué falta sirve más que un formulario lleno de marcas
 * rojas.
 */
export function motivoParaNoCobrar({
  items,
  medio,
  recibido,
  cobrado = null,
}: DatosCobro): string | null {
  if (items.length === 0) return 'El carrito está vacío.'

  // Un renglón en negativo sin motivo no se sabe si vuelve al estante, y uno
  // con motivo en positivo no es una devolución.
  const malMarcado = items.find((i) => i.cantidad < 0 !== Boolean(i.devolucion))
  if (malMarcado) return `Falta decir por qué se devuelve ${malMarcado.nombre}.`

  // Lo fallado queda anotado para reclamarlo, y sin saber qué tiene no hay
  // reclamo que hacer.
  const falladoSinDetalle = items.find(
    (i) => i.devolucion?.motivo === 'FALLADO' && i.devolucion.detalle.trim() === '',
  )
  if (falladoSinDetalle)
    return `Contá qué tiene ${falladoSinDetalle.nombre}: qué se rompió o qué no anda.`

  if (requiereCliente(medio)) {
    return 'La cuenta corriente necesita un cliente, y los clientes todavía no están cargados.'
  }

  const { total: calculado } = armarCobro(items, medio)
  const hayDevolucion = items.some((i) => i.devolucion)

  // Sin devoluciones, un total en cero es un error. Con devoluciones puede
  // dar cero --se cambió por algo del mismo precio-- o negativo: se le
  // devuelve plata.
  if (!hayDevolucion && !calculado.esPositivo()) return 'El total de la venta es cero.'

  // El redondeo es para no juntar monedas al cobrar. Al devolver se devuelve
  // lo que se cobró, justo.
  if (calculado.esNegativo() && cobrado !== null) {
    return 'En una devolución se devuelve justo lo calculado: sacá el redondeo.'
  }

  const total = totalACobrar(calculado, cobrado)

  // En efectivo se puede no anotar con cuánto pagó: hay ventas donde el cliente
  // paga justo y pedir el dato sería un paso al pedo. Pero si se anota algo,
  // tiene que alcanzar.
  if (pideVuelto(medio) && recibido !== null && total.esPositivo() && recibido.esMenorQue(total)) {
    return 'Lo que recibiste es menos que lo que se cobra.'
  }

  return null
}

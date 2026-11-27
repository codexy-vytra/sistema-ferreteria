/**
 * Los medios de pago y qué precio le corresponde a cada uno.
 *
 * Viven en el dominio porque son una regla del negocio, no un detalle de
 * pantalla. `contratos` los re-exporta para que el resto de la aplicación los
 * use sin asomarse acá.
 */

export const MEDIOS_PAGO = [
  'EFECTIVO',
  'TRANSFERENCIA',
  'TARJETA_DEBITO',
  'TARJETA_CREDITO',
  'MERCADO_PAGO',
  'CUENTA_CORRIENTE',
] as const

export type MedioPago = (typeof MEDIOS_PAGO)[number]

/** Las dos listas de precios que maneja la ferretería. */
export type ListaDePrecio = 'EFECTIVO' | 'LISTA'

const ETIQUETAS: Record<MedioPago, string> = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  TARJETA_DEBITO: 'Débito',
  TARJETA_CREDITO: 'Crédito',
  MERCADO_PAGO: 'Mercado Pago',
  CUENTA_CORRIENTE: 'Cuenta corriente',
}

export function etiquetaDeMedio(medio: MedioPago): string {
  return ETIQUETAS[medio]
}

/**
 * Qué lista de precios se cobra según cómo paga el cliente.
 *
 * El criterio es quién se queda con una comisión. Efectivo y transferencia
 * entran enteros al negocio, así que van al precio de contado. Las tarjetas y
 * Mercado Pago descuentan un porcentaje y financian, así que van al de lista.
 *
 * Esta función es el ÚNICO lugar donde se decide eso. Si mañana la
 * transferencia pasa a cobrarse a precio de lista, se cambia acá y cambia en
 * toda la aplicación: el carrito, el modal de cobro y lo que se guarda en la
 * venta salen de la misma respuesta.
 */
export function listaSegunMedio(medio: MedioPago): ListaDePrecio {
  switch (medio) {
    case 'EFECTIVO':
    case 'TRANSFERENCIA':
      return 'EFECTIVO'
    case 'TARJETA_DEBITO':
    case 'TARJETA_CREDITO':
    case 'MERCADO_PAGO':
    case 'CUENTA_CORRIENTE':
      return 'LISTA'
  }
}

/** Solo el efectivo necesita saber con cuánto pagó el cliente, para dar el vuelto. */
export function pideVuelto(medio: MedioPago): boolean {
  return medio === 'EFECTIVO'
}

/**
 * La cuenta corriente necesita un cliente al que anotarle la deuda.
 *
 * El módulo de clientes todavía no existe (Fase 7), así que por ahora esto
 * hace que el medio quede deshabilitado en la pantalla y rechazado en el
 * servidor. Es preferible a registrar una deuda que no es de nadie.
 */
export function requiereCliente(medio: MedioPago): boolean {
  return medio === 'CUENTA_CORRIENTE'
}

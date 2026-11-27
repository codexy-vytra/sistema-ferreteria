/**
 * Los errores de una venta.
 *
 * Son clases y no strings sueltos para que la capa de arriba pueda decidir qué
 * hacer con cada uno —un mensaje en pantalla, un reintento, un 409— sin tener
 * que leer el texto del mensaje.
 */

/** Falta algo para poder cobrar: el carrito vacío, el vuelto que no da. */
export class CobroInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo)
    this.name = 'CobroInvalidoError'
  }
}

/**
 * Esta venta ya estaba registrada: llegó dos veces el mismo `clientRequestId`.
 *
 * No es un error para el vendedor. Lo lanza la infraestructura cuando la base
 * rechaza el duplicado, y el caso de uso lo traduce en devolver la venta que ya
 * existía. Un doble clic en "Cobrar" no puede cobrar dos veces.
 */
export class VentaDuplicadaError extends Error {
  constructor(readonly clientRequestId: string) {
    super(`Ya existe una venta con el identificador ${clientRequestId}`)
    this.name = 'VentaDuplicadaError'
  }
}

/** El carrito tiene un código que no está en el catálogo. */
export class ProductoDeVentaInexistenteError extends Error {
  constructor(readonly codigoInterno: string) {
    super(`No existe ningún producto con el código ${codigoInterno}`)
    this.name = 'ProductoDeVentaInexistenteError'
  }
}

/**
 * La base no estaba disponible en ese instante, pero puede estarlo en el
 * siguiente.
 *
 * Es el caso de todos los días en el mostrador, y no una rareza: Neon
 * **suspende la base a los cinco minutos sin consultas** en el plan gratuito.
 * Despertarla tarda uno a tres segundos, y la primera venta después de un
 * rato tranquilo cae justo en esa ventana. Sin esto, el vendedor ve "probá de
 * nuevo" con el cliente enfrente, y lo que fallo no fue la venta: fue el
 * saludo a la base.
 *
 * La infraestructura la lanza cuando reconoce una falla de ese tipo —no se
 * pudo abrir la transacción a tiempo, la conexión se cayó, el servidor la
 * cerró— y el caso de uso vuelve a intentar. Reintentar es seguro porque el
 * `clientRequestId` es el mismo en todos los intentos: por más vueltas que
 * dé, la base deja entrar una sola venta.
 */
export class FallaPasajeraError extends Error {
  constructor(readonly causa: string) {
    super(`La base no respondió a tiempo (${causa})`)
    this.name = 'FallaPasajeraError'
  }
}

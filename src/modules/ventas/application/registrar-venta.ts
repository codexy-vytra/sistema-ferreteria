import { Dinero } from '@/shared/dominio/dinero'
import {
  armarCobro,
  calcularVuelto,
  motivoParaNoCobrar,
  redondeoDelCobro,
  totalACobrar,
} from '../domain/cobro'
import { CobroInvalidoError, FallaPasajeraError, VentaDuplicadaError } from '../domain/errores'
import { pideVuelto } from '../domain/medios-pago'
import type { Devolucion, ItemCarrito } from '../domain/carrito'
import type { MedioPago } from '../domain/medios-pago'
import type { VentaRegistrada, VentaSolicitud } from '../contratos'

/** Un renglón listo para grabar. Todo el dinero como string, como siempre. */
export interface LineaParaGrabar {
  codigoInterno: string
  nombre: string
  cantidad: number
  precioUnitario: string
  precioListaSnap: string
  subtotal: string
  /** En una devolución, por qué. La cantidad va negativa. */
  devolucion: Devolucion | null
}

export interface VentaParaGrabar {
  clientRequestId: string
  usuarioId: string
  medio: MedioPago
  fechaCliente: Date | null
  subtotal: string
  total: string
  redondeo: string
  recibido: string | null
  vuelto: string | null
  lineas: LineaParaGrabar[]
}

/**
 * Lo que hace falta del mundo exterior para registrar una venta.
 *
 * El puerto no sabe nada de Prisma ni de transacciones: eso es asunto de
 * infrastructure. Lo que sí es parte del contrato es que `registrar` sea
 * atómico —o queda la venta entera con su pago y sus movimientos de stock, o
 * no queda nada— y que lance `VentaDuplicadaError` si el `clientRequestId` ya
 * estaba.
 */
export interface RepoVentas {
  registrar(venta: VentaParaGrabar): Promise<VentaRegistrada>
  /** Para resolver el duplicado devolviendo la venta que ya existía. */
  buscarPorClientRequestId(clientRequestId: string): Promise<VentaRegistrada | null>
}

/**
 * Caso de uso: cobrar y registrar una venta.
 *
 * Tres cosas que no son obvias y son las que importan:
 *
 *  1. **Los totales se recalculan acá, no se le creen al navegador.** Lo que
 *     manda el cliente son los renglones con el precio que se le congeló al
 *     agregarlos; el total sale de volver a sumarlos con la misma función que
 *     usó la pantalla.
 *
 *  2. **Los precios SÍ son los que mandó el cliente.** Si alguien cambió el
 *     precio mientras la venta estaba armada, se cobra lo que se le dijo al
 *     cliente, no lo que dice la base ahora. El cliente ya acordó un precio.
 *
 *  3. **El duplicado no es un error.** Dos envíos con el mismo
 *     `clientRequestId` —un doble clic, un reintento por timeout— devuelven la
 *     misma venta. La garantía está en el `@unique` de la base, no en un `if`:
 *     dos requests simultáneos entran los dos al `if` y los dos lo pasan.
 */
export async function registrarVenta(
  solicitud: VentaSolicitud,
  usuarioId: string,
  deps: { repo: RepoVentas },
): Promise<VentaRegistrada> {
  const items: ItemCarrito[] = solicitud.items.map((i) => ({
    codigoInterno: i.codigoInterno,
    nombre: i.nombre,
    medida: i.medida,
    cantidad: i.cantidad,
    precioEfectivo: i.precioEfectivo,
    precioLista: i.precioLista,
    devolucion: i.devolucion ?? null,
  }))

  const recibido = solicitud.recibido === null ? null : Dinero.desde(solicitud.recibido)
  const cobrado = solicitud.cobrado === null ? null : Dinero.desde(solicitud.cobrado)

  const motivo = motivoParaNoCobrar({ items, medio: solicitud.medio, recibido, cobrado })
  if (motivo) throw new CobroInvalidoError(motivo)

  const cobro = armarCobro(items, solicitud.medio)

  // Lo que entra a la caja es lo COBRADO, que puede ser más que la suma de
  // los renglones: en el mostrador se redondea para no juntar monedas. La
  // diferencia se guarda aparte para que el total siga explicándose.
  const total = totalACobrar(cobro.total, cobrado)
  const redondeo = redondeoDelCobro(cobro.total, cobrado)

  // El vuelto solo existe en efectivo, y solo cuando el cliente paga: en una
  // devolución la plata sale y "con cuánto pagó" no quiere decir nada.
  const anotaRecibido = pideVuelto(solicitud.medio) && recibido !== null && total.esPositivo()
  const vuelto = anotaRecibido ? calcularVuelto(total, recibido) : null

  const paraGrabar: VentaParaGrabar = {
    clientRequestId: solicitud.clientRequestId,
    usuarioId,
    medio: solicitud.medio,
    fechaCliente: solicitud.fechaCliente === null ? null : new Date(solicitud.fechaCliente),
    subtotal: cobro.subtotal.aString(),
    total: total.aString(),
    redondeo: redondeo.aString(),
    recibido: anotaRecibido ? recibido.aString() : null,
    vuelto: vuelto === null ? null : vuelto.aString(),
    lineas: cobro.lineas.map((l) => ({
      codigoInterno: l.codigoInterno,
      nombre: l.nombre,
      cantidad: l.cantidad,
      precioUnitario: l.precioUnitario.aString(),
      precioListaSnap: l.precioListaSnap.aString(),
      subtotal: l.subtotal.aString(),
      devolucion: l.devolucion,
    })),
  }

  return intentarRegistrar(paraGrabar, deps)
}

/**
 * Espera entre intento e intento, en milisegundos.
 *
 * Son pocos y cortos: lo que se está esperando es que la transacción de la otra
 * caja termine de confirmar, cosa de milisegundos. Si después de esto sigue sin
 * resolverse, hay algo roto de verdad y es mejor fallar que seguir girando.
 */
const ESPERAS_ENTRE_INTENTOS = [20, 60, 180]

/**
 * Esperas para cuando la que no está es la base.
 *
 * Mucho más largas que las de arriba, y por un motivo distinto: acá no se
 * espera a otra caja, se espera a que Neon despierte. El plan gratuito
 * **suspende la base a los cinco minutos sin consultas** y volver a levantarla
 * tarda uno a tres segundos.
 *
 * Suman unos cinco segundos repartidos en cuatro intentos. Es mucho para una
 * pantalla y poco para un mostrador: la alternativa es que el vendedor vea
 * "probá de nuevo" con el cliente enfrente y tenga que volver a cobrar a mano.
 */
const ESPERAS_SI_LA_BASE_DUERME = [300, 800, 1500, 2500]

/**
 * Graba la venta, resolviendo la carrera con otro envío del mismo carrito.
 *
 * El caso que obliga a reintentar: Prisma detecta el duplicado con un
 * `ON CONFLICT`, que **no espera** a que la otra transacción confirme. Así que
 * se puede recibir "ya existe" y, un instante después, no encontrar la venta:
 * todavía no está confirmada. Verificado con cinco envíos simultáneos del mismo
 * carrito contra Postgres, en `tests/integracion/registrar-venta.test.ts`.
 *
 * Cuando pasa eso hay exactamente dos posibilidades, y las dos se arreglan
 * volviendo a intentar:
 *
 *  - la otra transacción confirma → el intento siguiente la encuentra y
 *    devuelve esa venta;
 *  - la otra transacción se cae y vuelve atrás → el intento siguiente inserta.
 *
 * El otro caso que obliga a reintentar es la base dormida. Neon suspende la
 * base a los cinco minutos sin consultas y despertarla tarda uno a tres
 * segundos, así que la primera venta después de un rato tranquilo se encuentra
 * con que no se puede ni abrir la transacción. No falló la venta: falló el
 * saludo a la base, y volver a intentar alcanza.
 *
 * Reintentar es seguro en los dos casos porque el `clientRequestId` es el
 * mismo en todos los intentos: por más vueltas que dé esto, la base deja
 * entrar una sola venta.
 */
async function intentarRegistrar(
  venta: VentaParaGrabar,
  deps: { repo: RepoVentas },
): Promise<VentaRegistrada> {
  let porDuplicado = 0
  let porLaBase = 0

  for (;;) {
    try {
      return await deps.repo.registrar(venta)
    } catch (error) {
      if (error instanceof FallaPasajeraError) {
        const espera = ESPERAS_SI_LA_BASE_DUERME[porLaBase++]
        if (espera === undefined) throw error
        await new Promise((seguir) => setTimeout(seguir, espera))
        continue
      }

      if (!(error instanceof VentaDuplicadaError)) throw error

      // La venta ya estaba. Se devuelve la de antes, marcada como repetida, y
      // el cliente la saca de la cola como si la hubiera grabado él.
      const existente = await deps.repo.buscarPorClientRequestId(venta.clientRequestId)
      if (existente) return { ...existente, repetida: true }

      const espera = ESPERAS_ENTRE_INTENTOS[porDuplicado++]
      if (espera === undefined) throw error
      await new Promise((seguir) => setTimeout(seguir, espera))
    }
  }
}

import { z } from 'zod'
import {
  CANTIDAD_MAXIMA,
  MOTIVOS_DEVOLUCION,
  etiquetaDeMotivo,
  type Devolucion,
  type MotivoDevolucion,
} from '../domain/carrito'
import {
  MEDIOS_PAGO,
  etiquetaDeMedio,
  listaSegunMedio,
  pideVuelto,
  requiereCliente,
} from '../domain/medios-pago'
import type { MedioPago } from '../domain/medios-pago'

/**
 * Contrato público de ventas.
 *
 * El POST de la venta es un Route Handler y no una Server Action porque tiene
 * que poder salir desde la cola offline (Fase 5), y de ahí no hay Server
 * Actions. El mismo esquema valida en el navegador y en el servidor, así que no
 * pueden desincronizarse.
 */

export {
  MEDIOS_PAGO,
  MOTIVOS_DEVOLUCION,
  etiquetaDeMedio,
  etiquetaDeMotivo,
  listaSegunMedio,
  pideVuelto,
  requiereCliente,
}
export type { Devolucion, MedioPago, MotivoDevolucion }

/** Importe en pesos, como string. El dinero nunca viaja como número. */
const importe = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Importe inválido')

export const itemVentaSchema = z
  .object({
    codigoInterno: z.string().trim().min(1).max(60),
    nombre: z.string().trim().min(1).max(200),
    medida: z.string().trim().max(40).nullable(),
    // Tres decimales: metros de cable, kilos de clavos. Negativa en una
    // devolución: el artículo vuelve.
    cantidad: z
      .number()
      .min(-CANTIDAD_MAXIMA)
      .max(CANTIDAD_MAXIMA)
      .multipleOf(0.001)
      .refine((n) => n !== 0, 'La cantidad no puede ser cero'),
    precioEfectivo: importe,
    precioLista: importe,
    /**
     * Por qué se devuelve, en los renglones en negativo.
     *
     * Ausente es una venta común: así lo que quedó en la cola offline de
     * antes de las devoluciones sigue entrando.
     */
    devolucion: z
      .object({
        motivo: z.enum(MOTIVOS_DEVOLUCION),
        detalle: z.string().trim().max(300),
      })
      .nullable()
      .default(null),
  })
  .refine((i) => i.cantidad < 0 === (i.devolucion !== null), {
    message: 'Una devolución va en negativo y con su motivo',
    path: ['devolucion'],
  })

export const ventaSolicitudSchema = z.object({
  /**
   * La genera el cliente al ABRIR el carrito, no al enviarlo.
   *
   * Así un doble clic en "Cobrar", un reintento por timeout o un reenvío desde
   * la cola offline llevan todos el mismo id, y la base —que lo tiene como
   * `@unique`— deja entrar uno solo.
   */
  clientRequestId: z.uuid(),
  medio: z.enum(MEDIOS_PAGO),
  /** Con cuánto pagó el cliente. Solo en efectivo, y es opcional. */
  recibido: importe.nullable(),
  /**
   * Lo que se le cobró, cuando no es lo que suman los renglones.
   *
   * El redondeo del mostrador: "17.190" se cobra 18.000 porque no hay
   * cambio. `null` es cobrar justo lo calculado. Nunca puede ser menos: el
   * servidor lo vuelve a verificar.
   */
  cobrado: importe.nullable(),
  /** El reloj del navegador al cerrar la venta. Para auditar las ventas offline. */
  fechaCliente: z.iso.datetime().nullable(),
  items: z.array(itemVentaSchema).min(1, 'El carrito está vacío').max(300),
})

// La forma de ENTRADA: el renglón sin `devolucion` es una venta común. Es lo
// que arma el navegador y lo que quedó guardado en la cola offline.
export type VentaSolicitud = z.input<typeof ventaSolicitudSchema>

/**
 * Cómo quedó el stock de un artículo después de la venta.
 *
 * Viaja de vuelta para que la lista baje el número en el lugar, sin volver
 * a pedir el catálogo entero: con 7.400 artículos, recargar para descontar
 * dos unidades son varios segundos y en el mostrador eso no existe.
 */
export interface ExistenciaDespues {
  codigoInterno: string
  stock: number
  /** Si cruzó su mínimo y se anotó solo en la lista de pedidos. */
  anotado: boolean
}

export interface VentaRegistrada {
  id: string
  numero: number
  /** ISO. La hora del servidor, que es la canónica. */
  fecha: string
  medio: MedioPago
  /** Lo cobrado, que es la plata que entra. */
  total: string
  /** Cuánto de ese total es redondeo. */
  redondeo: string
  vuelto: string | null
  /**
   * La venta ya estaba registrada y esta respuesta es la de antes.
   *
   * No es un error: es la idempotencia funcionando. La pantalla la trata igual
   * que a una venta nueva, porque para el vendedor es la misma venta.
   */
  repetida: boolean
  /**
   * El stock que quedó, por artículo.
   *
   * Vacío cuando la venta es repetida: esa ya descontó en su momento y
   * volver a bajar los números sería descontar dos veces en la pantalla.
   */
  existencias: ExistenciaDespues[]
}

export type RespuestaVenta = { ok: true; venta: VentaRegistrada } | { ok: false; error: string }

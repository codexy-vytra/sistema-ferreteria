import { Dinero } from '@/shared/dominio/dinero'
import type { MotivoDevolucion } from './carrito'

/**
 * Lo que los clientes devolvieron: la sección "Cambios y devoluciones".
 *
 * Cada devolución es un renglón en negativo dentro de una venta, así que no
 * hay una tabla aparte que se pueda desencontrar con la caja: lo que se ve
 * acá es exactamente lo que salió de la caja y lo que entró al local.
 *
 * Sirve para dos cosas. Lo **fallado** es mercadería que no se puede volver a
 * vender y que hay que reclamarle al proveedor: por eso cada renglón dice a
 * quién se le compra. Lo que **no le sirvió** ya volvió al estante; se lista
 * para ver qué se devuelve seguido, que suele ser un artículo mal explicado.
 */
export interface DevolucionRegistrada {
  /** El renglón de la venta. */
  id: string
  ventaNumero: number
  /** La hora del servidor, en ISO. */
  fecha: string
  /** El día en la zona de la ferretería, "2026-10-19". */
  dia: string
  codigoInterno: string
  nombre: string
  /** Cuántas se devolvieron, en positivo. Tres decimales: hay cable por metro. */
  cantidad: string
  /** Cuánta plata se devolvió por este renglón, en positivo. */
  importe: string
  motivo: MotivoDevolucion
  /** Qué pasó, como lo contó quien lo cargó. */
  detalle: string | null
  vendedor: string
  /** A quién se le compra hoy el artículo: a quién reclamarle lo fallado. */
  proveedor: string | null
  /** La venta se anuló: no salió plata ni entró nada. */
  anulada: boolean
}

export interface ResumenDeDevoluciones {
  /** Renglones fallados: lo que hay que reclamar. */
  fallados: number
  /** Renglones que volvieron al estante. */
  noLeSirvio: number
  /** La plata que salió por devoluciones. */
  devuelto: string
}

/**
 * Las cuentas de arriba de la sección.
 *
 * Las anuladas no suman, igual que en el registro de ventas: siguen a la
 * vista --esconderlas sería esconder que pasó algo-- pero no salió plata.
 */
export function resumirDevoluciones(
  devoluciones: readonly DevolucionRegistrada[],
): ResumenDeDevoluciones {
  let fallados = 0
  let noLeSirvio = 0
  let devuelto = Dinero.cero()

  for (const d of devoluciones) {
    if (d.anulada) continue
    if (d.motivo === 'FALLADO') fallados++
    else noLeSirvio++
    devuelto = devuelto.sumar(d.importe)
  }

  return { fallados, noLeSirvio, devuelto: devuelto.aString() }
}

/** Lo que se puede pedir por la dirección: `?motivo=fallado`. */
export function leerMotivo(texto: string | undefined | null): MotivoDevolucion | null {
  const arriba = (texto ?? '').toUpperCase()
  return arriba === 'FALLADO' || arriba === 'NO_LE_SIRVIO' ? arriba : null
}

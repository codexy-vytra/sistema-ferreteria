import type { MedioPago } from '../domain/medios-pago'
import type { RenglonDeVenta, VentaDelRegistro } from '../domain/registro'

/**
 * Lo que hace falta del mundo exterior para mostrar el registro de ventas.
 */
export interface RepoRegistroDeVentas {
  /**
   * Las ventas, de la más nueva a la más vieja.
   *
   * El filtro por medio va ACÁ y no en la pantalla: con un año de ventas, traer
   * todo al navegador para después descartar la mitad es trabajo y memoria que
   * no hacen falta.
   */
  listar(filtro: FiltroDeVentas): Promise<VentaDelRegistro[]>
  /** Cambia con qué se pagó una venta. Devuelve si existía. */
  cambiarMedio(ventaId: string, medio: MedioPago): Promise<boolean>
  /**
   * Los renglones de una venta.
   *
   * Se piden al abrir el detalle y no junto con el registro: quinientas
   * ventas de tres renglones son mil quinientas filas que casi nunca se
   * miran, y traerlas todas para mostrar una es pagar por nada.
   */
  renglones(ventaId: string): Promise<RenglonDeVenta[]>
}

export interface FiltroDeVentas {
  /** Vacío es "todos". */
  medios: readonly MedioPago[]
  /**
   * El primer día que entra, como "2026-10-08". `null` es desde siempre.
   *
   * El corte va ACÁ y no en la pantalla: con cincuenta ventas por día, el
   * tope de quinientas son diez días, y "este mes" filtrado en el navegador
   * mostraría un mes recortado sin avisar que lo recortó.
   */
  desde: string | null
  /** Hasta cuántas ventas traer. */
  limite: number
}

export class VentaInexistenteError extends Error {
  constructor(id: string) {
    super(`No existe la venta ${id}`)
    this.name = 'VentaInexistenteError'
  }
}

/**
 * Caso de uso: cambiar el medio de pago de una venta ya cerrada.
 *
 * Pasa todos los días en el mostrador: el cliente dice que paga con Mercado
 * Pago, la venta se cierra así, y al final la tarjeta no anda y paga en
 * efectivo. Sin poder corregirlo, el cierre de caja no cierra y la diferencia
 * aparece recién a la noche, cuando ya nadie se acuerda de cuál fue.
 *
 * Lo que NO hace es recalcular el total. El precio de contado y el de lista
 * son distintos, pero lo que se cobró ya se cobró: la venta guarda lo que el
 * cliente efectivamente pagó. Cambiar el total acá sería inventar una venta
 * que no ocurrió.
 */
export async function cambiarMedioDePago(
  ventaId: string,
  medio: MedioPago,
  deps: { repo: RepoRegistroDeVentas },
): Promise<void> {
  const existia = await deps.repo.cambiarMedio(ventaId, medio)
  if (!existia) throw new VentaInexistenteError(ventaId)
}

import { Dinero } from '@/shared/dominio/dinero'
import type { MotivoDevolucion } from './carrito'
import type { MedioPago } from './medios-pago'

/**
 * El registro de ventas: cómo se agrupa y cómo se suma.
 *
 * Reemplaza al cuaderno. Lo que se mira todos los días es "cuánto se hizo
 * hoy" y "cuánto entró en efectivo", así que el registro se lee por día y las
 * cuentas se hacen por día, no sobre el total acumulado.
 *
 * Es TypeScript puro: recibe las ventas ya leídas y devuelve cómo mostrarlas.
 * La fecha llega ya convertida a su día en la zona de la ferretería —acá no
 * se formatea nada—, porque en producción las funciones corren en UTC y
 * agrupar con la fecha cruda movería las ventas de la noche al día siguiente.
 */

/** Lo mínimo que hace falta de una venta para armar el registro. */
export interface VentaDelRegistro {
  id: string
  numero: number
  /** El día en la zona de la ferretería, "2026-10-07". Es la clave del grupo. */
  dia: string
  /** La hora del servidor, en ISO. */
  fecha: string
  medio: MedioPago
  /** Como string: el dinero nunca viaja como número. */
  total: string
  anulada: boolean
  vendedor: string
  renglones: number
}

/**
 * Un renglón de la venta, como se cobró.
 *
 * `precioUnitario` es **el que se cobró de verdad**, no el de lista ni el de
 * contado: el carrito ya eligió cuál según el medio de pago. Mostrar los dos
 * acá seria invitar a la pregunta de cuál se cobró, que es justamente la que
 * el detalle viene a contestar.
 */
export interface RenglonDeVenta {
  codigoInterno: string
  nombre: string
  /** Con tres decimales: metros de cable, kilos de clavos. Negativa si se devolvió. */
  cantidad: string
  precioUnitario: string
  subtotal: string
  /** Si el renglón fue una devolución, por qué y qué pasó. */
  motivoDevolucion: MotivoDevolucion | null
  detalleDevolucion: string | null
}

export interface DiaDeVentas {
  dia: string
  ventas: VentaDelRegistro[]
  /** Lo facturado ese día, sin contar las anuladas. */
  total: string
  cantidad: number
}

/**
 * Los medios que entran en la caja de "Mercado Pago y tarjetas".
 *
 * Son los que cobran comisión y acreditan aparte. La transferencia no está:
 * entra entera y al instante, pero tampoco es plata en el cajón, así que no
 * cuenta como efectivo. Suma al total y a ninguna de las dos cajas, que es la
 * verdad —y es preferible a inflar una de las dos—.
 */
const ELECTRONICOS: readonly MedioPago[] = ['MERCADO_PAGO', 'TARJETA_DEBITO', 'TARJETA_CREDITO']

export interface ResumenDeVentas {
  /** Todo lo facturado, cualquiera sea el medio. */
  total: string
  efectivo: string
  electronico: string
  /** Cuántas ventas, que no es lo mismo que cuántos artículos. */
  cantidad: number
}

/**
 * Las cuatro cuentas de arriba.
 *
 * Las anuladas no suman: una venta anulada no se facturó. Se siguen viendo en
 * el registro —borrarlas del listado sería esconder que pasó algo— pero no
 * entran en ninguna cuenta.
 */
export function resumirVentas(ventas: readonly VentaDelRegistro[]): ResumenDeVentas {
  let total = Dinero.cero()
  let efectivo = Dinero.cero()
  let electronico = Dinero.cero()
  let cantidad = 0

  for (const v of ventas) {
    if (v.anulada) continue
    const monto = Dinero.desde(v.total)
    total = total.sumar(monto)
    cantidad++
    if (v.medio === 'EFECTIVO') efectivo = efectivo.sumar(monto)
    else if (ELECTRONICOS.includes(v.medio)) electronico = electronico.sumar(monto)
  }

  return {
    total: total.aString(),
    efectivo: efectivo.aString(),
    electronico: electronico.aString(),
    cantidad,
  }
}

/**
 * Parte el registro en días.
 *
 * Las ventas llegan de la más nueva a la más vieja y salen igual: lo de hoy
 * va arriba, que es lo que se mira. Los días también.
 */
export function agruparPorDia(ventas: readonly VentaDelRegistro[]): DiaDeVentas[] {
  const dias: DiaDeVentas[] = []

  for (const v of ventas) {
    const ultimo = dias[dias.length - 1]
    if (ultimo && ultimo.dia === v.dia) {
      ultimo.ventas.push(v)
    } else {
      dias.push({ dia: v.dia, ventas: [v], total: '0.00', cantidad: 0 })
    }
  }

  // El total de cada día se calcula al final y con la misma función que el
  // de arriba: una sola forma de sumar, un solo lugar donde equivocarse.
  for (const d of dias) {
    const resumen = resumirVentas(d.ventas)
    d.total = resumen.total
    d.cantidad = resumen.cantidad
  }

  return dias
}

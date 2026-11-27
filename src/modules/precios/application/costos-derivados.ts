import { Dinero } from '@/shared/dominio/dinero'
import { costoDesdeLaMedidaCerrada, preciosConElCostoNuevo } from '../domain/costo-derivado'

/**
 * Deja al día los costos que salen de una medida cerrada.
 *
 * Se llama después de cualquier cosa que cambie un costo --el lápiz, el
 * Excel, un aumento por proveedor-- con lo que cambió. Busca los artículos
 * que sacan su costo de ahí y les recalcula costo y precio. Así no hay forma
 * de actualizar el rollo y que el metro se quede con el costo viejo.
 *
 * Es un solo paso: la medida cerrada no puede sacar, a su vez, su costo de
 * otra (`motivoParaNoDerivar`), así que no hay cadenas que seguir.
 */

/** De qué cambió el costo: artículos enteros, o algunas de sus cantidades (la caja). */
export interface OrigenDelCambio {
  productos: readonly string[]
  cantidades: readonly string[]
}

/** Un artículo que saca su costo de otro, con el costo actual de su medida cerrada. */
export interface DerivadoConSuOrigen {
  id: string
  codigoInterno: string
  costo: Dinero
  precioLista: Dinero
  precioEfectivo: Dinero
  divisor: string
  /** El costo de la medida cerrada. `null` si no lo tiene cargado. */
  costoDelOrigen: Dinero | null
}

export interface CambioPorLaMedidaCerrada {
  id: string
  codigoInterno: string
  costoAnterior: string
  costoNuevo: string
  precioListaAnterior: string
  precioListaNuevo: string
  precioEfectivoAnterior: string
  precioEfectivoNuevo: string
}

export interface RepoCostosDerivados {
  /** Los que sacan su costo de esos artículos o cantidades; con `'todos'`, todos. */
  derivadosDe(origen: OrigenDelCambio | 'todos'): Promise<DerivadoConSuOrigen[]>
  /** `usuarioId` en null cuando escribe un script, sin nadie en la pantalla. */
  guardar(cambios: readonly CambioPorLaMedidaCerrada[], usuarioId: string | null): Promise<void>
  /** La caja de la que el artículo saca su costo, si la saca de una. */
  cajaDe(productoId: string): Promise<CajaConSuCosto | null>
  guardarCaja(caja: CajaConSuCosto): Promise<void>
}

/** Una de las otras cantidades de un artículo --la caja-- con su costo y sus precios. */
export interface CajaConSuCosto {
  id: string
  /** `null` si nunca se le cargó: la planilla no lo traía. */
  costo: Dinero | null
  precioLista: Dinero
  precioEfectivo: Dinero
}

/**
 * Calcula los cambios sin escribir nada.
 *
 * Un derivado cuyo costo ya es el que corresponde no se toca: no ensucia el
 * historial ni le mueve la fecha del precio.
 */
export async function calcularCostosDerivados(
  origen: OrigenDelCambio | 'todos',
  deps: { repo: RepoCostosDerivados },
): Promise<CambioPorLaMedidaCerrada[]> {
  if (origen !== 'todos' && origen.productos.length === 0 && origen.cantidades.length === 0) {
    return []
  }
  const derivados = await deps.repo.derivadosDe(origen)
  const cambios: CambioPorLaMedidaCerrada[] = []

  for (const d of derivados) {
    if (d.costoDelOrigen === null) continue
    const costoNuevo = costoDesdeLaMedidaCerrada(d.costoDelOrigen, d.divisor)
    if (costoNuevo.esIgualA(d.costo)) continue

    const nuevo = preciosConElCostoNuevo(d, costoNuevo)
    cambios.push({
      id: d.id,
      codigoInterno: d.codigoInterno,
      costoAnterior: d.costo.aStringCosto(),
      costoNuevo: nuevo.costo.aStringCosto(),
      precioListaAnterior: d.precioLista.aString(),
      precioListaNuevo: nuevo.precioLista.aString(),
      precioEfectivoAnterior: d.precioEfectivo.aString(),
      precioEfectivoNuevo: nuevo.precioEfectivo.aString(),
    })
  }
  return cambios
}

/** Calcula y escribe. Devuelve lo que cambió, para dejar la lista al día. */
export async function propagarCostos(
  origen: OrigenDelCambio | 'todos',
  usuarioId: string | null,
  deps: { repo: RepoCostosDerivados },
): Promise<CambioPorLaMedidaCerrada[]> {
  const cambios = await calcularCostosDerivados(origen, deps)
  if (cambios.length > 0) await deps.repo.guardar(cambios, usuarioId)
  return cambios
}

/**
 * Cambia el costo de la caja de la que un artículo saca el suyo.
 *
 * Es lo que se actualiza cuando llega la factura: la caja de 200. La caja
 * mantiene su ganancia --su precio se mueve con su costo-- y el artículo por
 * 10, que sale de ella, se recalcula en el mismo paso.
 */
export async function cambiarCostoDeLaCaja(
  productoId: string,
  costoNuevo: Dinero,
  usuarioId: string,
  deps: { repo: RepoCostosDerivados },
): Promise<{ caja: CajaConSuCosto; derivados: CambioPorLaMedidaCerrada[] } | null> {
  const caja = await deps.repo.cajaDe(productoId)
  if (caja === null) return null
  if (caja.costo !== null && caja.costo.esIgualA(costoNuevo)) return { caja, derivados: [] }

  const nueva = {
    id: caja.id,
    // Sin costo anterior no hay proporción: el precio de la caja queda como
    // estaba y solo se le pone el costo (ver `preciosConElCostoNuevo`).
    ...preciosConElCostoNuevo({ ...caja, costo: caja.costo ?? Dinero.cero() }, costoNuevo),
  }
  await deps.repo.guardarCaja(nueva)
  const derivados = await propagarCostos({ productos: [], cantidades: [caja.id] }, usuarioId, deps)
  return { caja: nueva, derivados }
}

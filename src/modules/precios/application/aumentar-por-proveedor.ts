import { Dinero } from '@/shared/dominio/dinero'
import {
  aumentar,
  aumentarOtroPrecio,
  motivoParaNoAumentar,
  type ArticuloQueAumenta,
  type OtroPrecioQueAumenta,
} from '../domain/aumento-de-proveedor'
import { propagarCostos, type RepoCostosDerivados } from './costos-derivados'

/**
 * Carga el aumento que avisó un proveedor sobre todo su catálogo.
 *
 * "Bulosur sube todo un 10%" llega por teléfono y hasta ahora había que
 * entrar artículo por artículo. Son proveedores de doscientos y de mil.
 *
 * Dos cosas que no son negociables:
 *
 *  1. **Se ve antes de aplicarse.** La cuenta se hace primero y se muestra:
 *     cuántos artículos toca, cuánto sube el costo total y tres ejemplos de
 *     cómo queda cada precio. Un aumento mal cargado sobre mil artículos no
 *     se arregla a mano.
 *  2. **Queda en el historial.** Cada artículo deja su renglón con el precio
 *     de antes y el de después, igual que una edición a mano. Sin eso no hay
 *     forma de volver atrás ni de explicar por qué cambió un precio.
 */

/** Un artículo del proveedor, como lo necesita la cuenta. */
export interface ArticuloDelProveedor extends ArticuloQueAumenta {
  id: string
  codigoInterno: string
  nombre: string
  /** El mismo artículo a otras cantidades: suben con él. */
  otrosPrecios: (OtroPrecioQueAumenta & { id: string })[]
  /**
   * Si su costo sale de una medida cerrada (la celda en rojo).
   *
   * Ese no se aumenta: sigue a su medida cerrada. Si la medida cerrada es
   * de este mismo proveedor, sube con ella; si no, no tiene por qué subir.
   */
  saleDeOtro: boolean
}

export interface RepoAumento {
  /** Los artículos que se le compran a este proveedor. */
  delProveedor(proveedorId: string): Promise<ArticuloDelProveedor[]>
  /** El nombre, para poder decir sobre quién se está trabajando. */
  nombreDelProveedor(proveedorId: string): Promise<string | null>
  guardar(cambios: readonly CambioDePrecio[], usuarioId: string): Promise<void>
}

export interface CambioDePrecio {
  id: string
  costoAnterior: string
  costoNuevo: string
  precioListaAnterior: string
  precioListaNuevo: string
  precioEfectivoAnterior: string
  precioEfectivoNuevo: string
  /** Los precios a otras cantidades, ya aumentados. */
  otrosPrecios: OtroPrecioAumentado[]
  /**
   * Solo cambian sus otras cantidades: el costo del artículo sale de una
   * medida cerrada y se recalcula con ella, no con el porcentaje.
   */
  soloOtrosPrecios: boolean
}

export interface OtroPrecioAumentado {
  id: string
  costoNuevo: string | null
  precioListaNuevo: string
  precioEfectivoNuevo: string
}

/** Lo que se muestra antes de aplicar, y lo que queda después. */
export interface VistaDelAumento {
  proveedor: string
  porcentaje: string
  articulos: number
  /** Cuántos no tienen margen y arrastran el porcentaje en el precio. */
  sinMargen: number
  /** Cuántos no reciben el porcentaje: su costo sale de una medida cerrada. */
  siguenASuMedidaCerrada: number
  costoTotalAntes: string
  costoTotalDespues: string
  ejemplos: EjemploDelAumento[]
}

export interface EjemploDelAumento {
  codigoInterno: string
  nombre: string
  costoAntes: string
  costoDespues: string
  efectivoAntes: string
  efectivoDespues: string
}

/** Cuántos ejemplos se muestran. Tres alcanzan para reconocer un error. */
const EJEMPLOS = 3

export class AumentoInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo)
    this.name = 'AumentoInvalidoError'
  }
}

/**
 * Calcula el aumento sin escribir nada.
 *
 * Lo usan los dos lados: la pantalla para mostrar la vista previa, y el
 * propio `aplicarAumento` antes de guardar. Que sea la misma función es lo
 * que garantiza que lo que se vio sea lo que se aplica.
 */
export async function calcularAumento(
  proveedorId: string,
  porcentaje: string,
  repo: RepoAumento,
): Promise<{ vista: VistaDelAumento; cambios: CambioDePrecio[] }> {
  const motivo = motivoParaNoAumentar(porcentaje)
  if (motivo) throw new AumentoInvalidoError(motivo)

  const proveedor = await repo.nombreDelProveedor(proveedorId)
  if (proveedor === null) throw new AumentoInvalidoError('Ese proveedor no existe.')

  const articulos = await repo.delProveedor(proveedorId)
  if (articulos.length === 0) {
    throw new AumentoInvalidoError(`${proveedor} no tiene artículos cargados.`)
  }

  const limpio = porcentaje.trim().replace(',', '.')
  const cambios: CambioDePrecio[] = []
  const ejemplos: EjemploDelAumento[] = []
  let sinMargen = 0
  let siguenASuMedidaCerrada = 0
  let antes = Dinero.cero()
  let despues = Dinero.cero()

  for (const a of articulos) {
    const otrosPrecios = a.otrosPrecios.map((o) => {
      const aumentado = aumentarOtroPrecio(o, limpio)
      return {
        id: o.id,
        costoNuevo: aumentado.costo?.aStringCosto() ?? null,
        precioListaNuevo: aumentado.precioLista.aString(),
        precioEfectivoNuevo: aumentado.precioEfectivo.aString(),
      }
    })

    if (a.saleDeOtro) {
      // El costo de este lo decide su medida cerrada, no el porcentaje. Sus
      // otras cantidades sí suben: si es el tornillo por 10, su caja es de
      // este proveedor y es la que lo arrastra.
      siguenASuMedidaCerrada++
      cambios.push({
        id: a.id,
        costoAnterior: a.costo.aStringCosto(),
        costoNuevo: a.costo.aStringCosto(),
        precioListaAnterior: a.precioLista.aString(),
        precioListaNuevo: a.precioLista.aString(),
        precioEfectivoAnterior: a.precioEfectivo.aString(),
        precioEfectivoNuevo: a.precioEfectivo.aString(),
        otrosPrecios,
        soloOtrosPrecios: true,
      })
      continue
    }

    const nuevo = aumentar(a, limpio)
    if (!nuevo.desdeElMargen) sinMargen++
    antes = antes.sumar(a.costo)
    despues = despues.sumar(nuevo.costo)

    cambios.push({
      id: a.id,
      costoAnterior: a.costo.aStringCosto(),
      costoNuevo: nuevo.costo.aStringCosto(),
      precioListaAnterior: a.precioLista.aString(),
      precioListaNuevo: nuevo.precioLista.aString(),
      precioEfectivoAnterior: a.precioEfectivo.aString(),
      precioEfectivoNuevo: nuevo.precioEfectivo.aString(),
      otrosPrecios,
      soloOtrosPrecios: false,
    })

    if (ejemplos.length < EJEMPLOS) {
      ejemplos.push({
        codigoInterno: a.codigoInterno,
        nombre: a.nombre,
        costoAntes: a.costo.aString(),
        costoDespues: nuevo.costo.aString(),
        efectivoAntes: a.precioEfectivo.aString(),
        efectivoDespues: nuevo.precioEfectivo.aString(),
      })
    }
  }

  return {
    vista: {
      proveedor,
      porcentaje: limpio,
      articulos: articulos.length - siguenASuMedidaCerrada,
      sinMargen,
      siguenASuMedidaCerrada,
      costoTotalAntes: antes.aString(),
      costoTotalDespues: despues.aString(),
      ejemplos,
    },
    cambios,
  }
}

/**
 * Calcula y escribe. La cuenta es la misma que mostró la vista previa.
 *
 * Después deja al día los costos que salen de lo que cambió: el metro del
 * rollo que subió, el tornillo por 10 de la caja que subió. Así ningún
 * derivado queda con el costo de antes del aumento.
 */
export async function aplicarAumento(
  proveedorId: string,
  porcentaje: string,
  usuarioId: string,
  repo: RepoAumento,
  repoCostos: RepoCostosDerivados,
): Promise<VistaDelAumento> {
  const { vista, cambios } = await calcularAumento(proveedorId, porcentaje, repo)
  await repo.guardar(cambios, usuarioId)
  await propagarCostos(
    {
      productos: cambios.filter((c) => !c.soloOtrosPrecios).map((c) => c.id),
      cantidades: cambios.flatMap((c) => c.otrosPrecios.map((o) => o.id)),
    },
    usuarioId,
    { repo: repoCostos },
  )
  return vista
}

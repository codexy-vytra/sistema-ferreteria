import { Dinero } from '@/shared/dominio/dinero'
import { construirTextoBusqueda } from '@/shared/dominio/texto-busqueda'
import type { EdicionProducto, ProductoEditado } from '@/modules/catalogo/contratos'

/**
 * Lo que hace falta del mundo exterior para editar un producto.
 */
export interface RepoEdicion {
  /** Datos actuales, para poder registrar qué cambió. */
  actual(codigoInterno: string): Promise<{
    id: string
    nombre: string
    grupo: string | null
    costo: string
    precioLista: string
    precioEfectivo: string
    stock: string
    stockMinimo: string
    /**
     * De dónde sale el costo, explicado: "551 TACO DE NYLON SX ÷ 500".
     * `null` si se carga a mano.
     */
    costoSaleDe: string | null
  } | null>

  guardar(
    id: string,
    datos: {
      nombre: string
      marca: string | null
      medida: string | null
      color: string | null
      costo: string
      precioLista: string
      precioEfectivo: string
      activo: boolean
      stock: string
      stockMinimo: string
      textoBusqueda: string
    },
    anterior: {
      costo: string
      precioLista: string
      precioEfectivo: string
      stock: string
    },
    usuarioId: string,
  ): Promise<{ precioActualizadoEn: string | null }>
}

/** El descuento vigente, para recalcular el precio de contado. */
export interface CalculadorEfectivo {
  (precioLista: Dinero): Dinero
}

/**
 * El costo de este artículo sale de otro y se lo quiso cambiar a mano.
 *
 * Es la celda en rojo de la planilla: no se toca, se toca la medida cerrada.
 * Cambiarlo acá duraría hasta la próxima vez que se actualice el rollo o la
 * caja, que lo pisaría sin avisar.
 */
export class CostoDerivadoError extends Error {
  constructor(saleDe: string) {
    super(`El costo de este artículo sale de ${saleDe}: cambiá el de la medida cerrada.`)
    this.name = 'CostoDerivadoError'
  }
}

export class ProductoInexistenteError extends Error {
  constructor(codigo: string) {
    super(`No existe ningún producto con el código ${codigo}`)
    this.name = 'ProductoInexistenteError'
  }
}

/**
 * Caso de uso: editar un producto.
 *
 * El precio de contado no se recibe, se recalcula: es derivado del de lista y
 * tener dos fuentes para el mismo número termina en que no coinciden.
 *
 * El texto de búsqueda también se rearma acá. Si se dejara el viejo, un
 * producto renombrado seguiría apareciendo con el nombre anterior y no con el
 * nuevo, que es el tipo de error que nadie nota hasta que alguien no encuentra
 * algo en el mostrador.
 */
export async function editarProducto(
  edicion: EdicionProducto,
  usuarioId: string,
  deps: { repo: RepoEdicion; calcularEfectivo: CalculadorEfectivo },
): Promise<{ productoId: string; precioEfectivo: string; producto: ProductoEditado }> {
  const actual = await deps.repo.actual(edicion.codigoInterno)
  if (!actual) throw new ProductoInexistenteError(edicion.codigoInterno)
  if (
    actual.costoSaleDe !== null &&
    !Dinero.desde(edicion.costo).esIgualA(Dinero.desde(actual.costo))
  ) {
    throw new CostoDerivadoError(actual.costoSaleDe)
  }

  const precioLista = Dinero.desde(edicion.precioLista)
  const precioEfectivo = deps.calcularEfectivo(precioLista)
  const costo = Dinero.desde(edicion.costo)

  const textoBusqueda = construirTextoBusqueda({
    nombre: edicion.nombre,
    codigoInterno: edicion.codigoInterno,
    grupo: edicion.marca ?? actual.grupo,
  })

  const { precioActualizadoEn } = await deps.repo.guardar(
    actual.id,
    {
      nombre: edicion.nombre,
      marca: edicion.marca,
      medida: edicion.medida,
      color: edicion.color,
      costo: costo.aStringCosto(),
      precioLista: precioLista.aString(),
      precioEfectivo: precioEfectivo.aString(),
      activo: edicion.activo,
      stock: edicion.stock,
      stockMinimo: edicion.stockMinimo,
      textoBusqueda,
    },
    {
      costo: actual.costo,
      precioLista: actual.precioLista,
      precioEfectivo: actual.precioEfectivo,
      stock: actual.stock,
    },
    usuarioId,
  )

  // Se devuelve el artículo entero y no solo el precio para que la lista lo
  // reemplace en el lugar en vez de volver a bajar el catálogo. Con 7.400
  // artículos, recargar para cambiar un precio son varios segundos, y
  // corrigiendo veinte seguidos se vuelve inusable.
  return {
    productoId: actual.id,
    precioEfectivo: precioEfectivo.aString(),
    producto: {
      codigoInterno: edicion.codigoInterno,
      nombre: edicion.nombre,
      marca: edicion.marca,
      medida: edicion.medida,
      color: edicion.color,
      costo: costo.aStringCosto(),
      precioLista: precioLista.aString(),
      precioEfectivo: precioEfectivo.aString(),
      activo: edicion.activo,
      stock: Number(edicion.stock),
      stockMinimo: Number(edicion.stockMinimo),
      precioActualizadoEn,
      textoBusqueda,
    },
  }
}

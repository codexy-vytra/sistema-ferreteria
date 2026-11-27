import { Dinero, sumarDinero } from '@/shared/dominio/dinero'
import { CANTIDAD_MAXIMA, normalizarCantidad } from '@/shared/dominio/cantidad'

// Se re-exportan para que quien ya usa el carrito no tenga que saber que la
// cantidad se mudó a `shared` cuando la lista de faltantes también la necesitó.
export { CANTIDAD_MAXIMA, normalizarCantidad }

/**
 * El carrito de una venta.
 *
 * Son funciones puras sobre una lista inmutable: no hay estado escondido, y
 * cada operación devuelve un carrito nuevo. Eso hace que las cuentas se puedan
 * testear sin montar nada y que la pantalla no pueda dejar el carrito en un
 * estado raro.
 *
 * Los precios se guardan como string, igual que en todo el sistema. El carrito
 * congela el precio al momento de agregar: si alguien cambia el precio del
 * producto mientras hay una venta armada en otra PC, lo que se cobra es lo que
 * se le dijo al cliente.
 */

export interface ItemCarrito {
  codigoInterno: string
  nombre: string
  medida: string | null
  /**
   * Cantidad. Decimal, porque hay cable por metro y clavos por kilo.
   *
   * Negativa en una devolución: el artículo vuelve y la plata sale.
   */
  cantidad: number
  /** Precio unitario de contado, congelado al agregar. */
  precioEfectivo: string
  /** Precio unitario de lista, congelado al agregar. */
  precioLista: string
  /** Si el renglón es algo que el cliente devuelve, por qué. */
  devolucion?: Devolucion | null
}

/**
 * Por qué se devuelve un artículo. Decide qué pasa con el stock.
 *
 *  - `FALLADO`: vino roto o no funciona. No vuelve al estante: queda anotado
 *    en Cambios y devoluciones, para reclamarlo.
 *  - `NO_LE_SIRVIO`: funciona, pero no era lo que buscaba. Vuelve al stock.
 */
export const MOTIVOS_DEVOLUCION = ['FALLADO', 'NO_LE_SIRVIO'] as const
export type MotivoDevolucion = (typeof MOTIVOS_DEVOLUCION)[number]

export interface Devolucion {
  motivo: MotivoDevolucion
  /** Qué pasó, como lo cuenta el cliente: "no enciende", "era de 1/2". */
  detalle: string
}

/** Cómo se dice cada motivo en el mostrador. */
export function etiquetaDeMotivo(motivo: MotivoDevolucion): string {
  return motivo === 'FALLADO' ? 'Fallado o roto' : 'No le sirvió'
}

/**
 * Con qué se identifica un renglón del carrito.
 *
 * No alcanza con el código: en un cambio por el mismo artículo --se rompió y
 * se lleva otro igual-- el mismo código está dos veces, una que entra y una
 * que sale. Son dos renglones y no se pueden sumar: el de la devolución
 * lleva su motivo y el otro no.
 */
export function claveDelRenglon(item: Pick<ItemCarrito, 'codigoInterno' | 'devolucion'>): string {
  return item.devolucion ? `${item.codigoInterno}~devuelto` : item.codigoInterno
}

export interface TotalesCarrito {
  /** Cuántos renglones distintos. */
  renglones: number
  /** Suma de las cantidades. */
  unidades: number
  totalEfectivo: Dinero
  totalLista: Dinero
  /** Lo que se ahorra pagando en efectivo. */
  ahorroEfectivo: Dinero
}

/** Lo mínimo que hace falta saber de un producto para meterlo al carrito. */
export interface ProductoParaCarrito {
  codigoInterno: string
  nombre: string
  medida: string | null
  precioEfectivo: string
  precioLista: string
}

/**
 * Agrega un producto.
 *
 * Si ya estaba, SUMA a la cantidad en vez de duplicar el renglón: el vendedor
 * que agrega dos veces el mismo tornillo quiere cuatro tornillos, no dos
 * renglones de dos.
 */
export function agregar(
  carrito: readonly ItemCarrito[],
  producto: ProductoParaCarrito,
  cantidad: number,
): ItemCarrito[] {
  const cant = normalizarCantidad(cantidad)
  if (cant === 0) return [...carrito]

  // Suma solo a lo que se vende: si el mismo artículo está como devolución,
  // es otro renglón (ver `claveDelRenglon`).
  const clave = producto.codigoInterno
  const existente = carrito.find((i) => claveDelRenglon(i) === clave)
  if (existente) {
    return carrito.map((i) =>
      claveDelRenglon(i) === clave ? { ...i, cantidad: normalizarCantidad(i.cantidad + cant) } : i,
    )
  }

  return [
    ...carrito,
    {
      codigoInterno: producto.codigoInterno,
      nombre: producto.nombre,
      medida: producto.medida,
      cantidad: cant,
      precioEfectivo: producto.precioEfectivo,
      precioLista: producto.precioLista,
    },
  ]
}

/**
 * Cambia la cantidad de un renglón. En cero, el renglón se va.
 *
 * La cantidad es **cuántas**, siempre positiva, que es lo que se escribe en
 * el contador. En una devolución el signo lo pone el renglón: devolver tres
 * es -3, y nadie tendría que tipear el menos.
 */
export function cambiarCantidad(
  carrito: readonly ItemCarrito[],
  clave: string,
  cantidad: number,
): ItemCarrito[] {
  const cant = normalizarCantidad(cantidad)
  if (cant === 0) return quitar(carrito, clave)
  return carrito.map((i) =>
    claveDelRenglon(i) === clave ? { ...i, cantidad: i.devolucion ? -cant : cant } : i,
  )
}

export function quitar(carrito: readonly ItemCarrito[], clave: string): ItemCarrito[] {
  return carrito.filter((i) => claveDelRenglon(i) !== clave)
}

/**
 * Pasa un renglón a devolución: el artículo vuelve y la plata sale.
 *
 * Así se carga lo que el cliente trae: se busca el artículo, se agrega como
 * siempre y se marca. Si ya había una devolución del mismo artículo, se
 * suman: son las mismas unidades volviendo, y queda el motivo nuevo.
 *
 * Sobre un renglón que ya es devolución, solo le cambia el motivo.
 */
export function marcarComoDevolucion(
  carrito: readonly ItemCarrito[],
  clave: string,
  devolucion: Devolucion,
): ItemCarrito[] {
  const renglon = carrito.find((i) => claveDelRenglon(i) === clave)
  if (!renglon) return [...carrito]
  const cuantas = Math.abs(renglon.cantidad)

  if (renglon.devolucion) {
    return carrito.map((i) => (claveDelRenglon(i) === clave ? { ...i, devolucion } : i))
  }

  const claveDevuelto = claveDelRenglon({ codigoInterno: renglon.codigoInterno, devolucion })
  const yaDevuelto = carrito.find((i) => claveDelRenglon(i) === claveDevuelto)
  if (yaDevuelto) {
    return carrito
      .filter((i) => claveDelRenglon(i) !== clave)
      .map((i) =>
        claveDelRenglon(i) === claveDevuelto
          ? { ...i, devolucion, cantidad: -normalizarCantidad(Math.abs(i.cantidad) + cuantas) }
          : i,
      )
  }

  return carrito.map((i) =>
    claveDelRenglon(i) === clave ? { ...i, devolucion, cantidad: -cuantas } : i,
  )
}

export function vaciar(): ItemCarrito[] {
  return []
}

/** El subtotal de un renglón, ya redondeado a centavos. */
export function subtotal(item: ItemCarrito, lista = false): Dinero {
  return Dinero.desde(lista ? item.precioLista : item.precioEfectivo)
    .multiplicarPor(item.cantidad)
    .redondearAPrecio()
}

/**
 * Los totales del carrito.
 *
 * El total es la suma de los subtotales YA REDONDEADOS, no el redondeo de la
 * suma. Es lo que hace que el ticket cierre: el cliente paga la suma de lo que
 * ve en cada renglón, no un número calculado por otro camino.
 */
export function calcularTotales(carrito: readonly ItemCarrito[]): TotalesCarrito {
  const totalEfectivo = sumarDinero(carrito.map((i) => subtotal(i)))
  const totalLista = sumarDinero(carrito.map((i) => subtotal(i, true)))

  return {
    renglones: carrito.length,
    // Las que se mueven, para los dos lados: un cambio de una por una son dos.
    unidades: carrito.reduce((suma, i) => suma + Math.abs(i.cantidad), 0),
    totalEfectivo,
    totalLista,
    ahorroEfectivo: totalLista.restar(totalEfectivo),
  }
}

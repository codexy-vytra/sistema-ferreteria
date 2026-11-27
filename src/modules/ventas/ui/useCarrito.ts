'use client'

import { useCallback, useMemo, useReducer } from 'react'
import {
  agregar,
  calcularTotales,
  cambiarCantidad,
  claveDelRenglon,
  marcarComoDevolucion,
  normalizarCantidad,
  quitar,
  type Devolucion,
  type ItemCarrito,
  type ProductoParaCarrito,
} from '../domain/carrito'

/**
 * El carrito de la venta en curso.
 *
 * Toda la aritmética vive en el dominio; acá solo se guarda el estado.
 *
 * Hay dos cosas distintas y conviene no confundirlas:
 *
 *  - `cantidades`: lo que el vendedor puso en el contador de una fila y
 *    todavía NO agregó. Es un borrador por fila.
 *  - `items`: lo que ya está en el carrito.
 *
 * El borrador vive acá y no en cada fila porque la lista está virtualizada:
 * las filas se desmontan al salir de pantalla y se llevarían el número puesto.
 *
 * Se usa un reducer y no varios `useState` por una razón concreta: apretar el
 * "+" tres veces seguidas con `useState` hacía que los tres clics leyeran la
 * misma cantidad vieja —la de antes del redibujado— y el contador quedaba en 1
 * en vez de 3. Con un reducer, cada acción se aplica sobre el estado real, y
 * eso vale para todas las acciones, no solo para la que descubrió el problema.
 */

interface EstadoCarrito {
  items: ItemCarrito[]
  /** Borradores por producto: lo tipeado en el contador, sin agregar todavía. */
  cantidades: Record<string, number>
  /**
   * Identificador de esta venta, generado AL ABRIR el carrito y no al cobrar.
   *
   * Es la clave de idempotencia: un doble clic en "Cobrar", un reintento por
   * timeout o un reenvío desde la cola offline llevan todos el mismo id, y el
   * `@unique` de la base deja entrar una sola venta. Generarlo al enviar daría
   * un id distinto por intento, que es justo lo contrario de lo que hace falta.
   */
  clientRequestId: string
}

type Accion =
  | { tipo: 'fijarContador'; codigoInterno: string; cantidad: number }
  | { tipo: 'sumarAlContador'; codigoInterno: string; delta: number }
  | { tipo: 'agregar'; producto: ProductoParaCarrito }
  // Los renglones del carrito se nombran por su clave y no por el código: el
  // mismo artículo puede estar una vez vendido y otra devuelto.
  | { tipo: 'cambiarEnCarrito'; clave: string; cantidad: number }
  | { tipo: 'sumarEnCarrito'; clave: string; delta: number }
  | { tipo: 'quitar'; clave: string }
  | { tipo: 'marcarDevolucion'; clave: string; devolucion: Devolucion }
  /** El id viene en la acción y no se genera adentro: el reducer es puro. */
  | { tipo: 'vaciar'; clientRequestId: string }

function carritoVacio(): EstadoCarrito {
  return { items: [], cantidades: {}, clientRequestId: crypto.randomUUID() }
}

function reducir(estado: EstadoCarrito, accion: Accion): EstadoCarrito {
  switch (accion.tipo) {
    case 'fijarContador':
      return {
        ...estado,
        cantidades: {
          ...estado.cantidades,
          [accion.codigoInterno]: normalizarCantidad(accion.cantidad),
        },
      }

    case 'sumarAlContador':
      return {
        ...estado,
        cantidades: {
          ...estado.cantidades,
          [accion.codigoInterno]: normalizarCantidad(
            (estado.cantidades[accion.codigoInterno] ?? 0) + accion.delta,
          ),
        },
      }

    case 'agregar': {
      const codigo = accion.producto.codigoInterno
      // Con el contador en cero se agrega UNA unidad: llevar uno es lo más
      // común, y obligar a tocar el más antes del carrito sería un clic de más
      // en la operación que más se repite.
      const cantidad = estado.cantidades[codigo] ?? 0
      return {
        ...estado,
        items: agregar(estado.items, accion.producto, cantidad || 1),
        // El contador vuelve a cero: ya quedó registrado en el carrito, y
        // dejarlo cargado invita a agregar el doble sin querer.
        cantidades: { ...estado.cantidades, [codigo]: 0 },
      }
    }

    case 'cambiarEnCarrito':
      return {
        ...estado,
        items: cambiarCantidad(estado.items, accion.clave, accion.cantidad),
      }

    case 'sumarEnCarrito': {
      const item = estado.items.find((i) => claveDelRenglon(i) === accion.clave)
      if (!item) return estado
      // El contador cuenta cuántas, sin signo: en una devolución, el "+"
      // devuelve una más.
      return {
        ...estado,
        items: cambiarCantidad(estado.items, accion.clave, Math.abs(item.cantidad) + accion.delta),
      }
    }

    case 'quitar':
      return { ...estado, items: quitar(estado.items, accion.clave) }

    case 'marcarDevolucion':
      return {
        ...estado,
        items: marcarComoDevolucion(estado.items, accion.clave, accion.devolucion),
      }

    case 'vaciar':
      // Carrito nuevo, venta nueva: el identificador de idempotencia cambia.
      return { items: [], cantidades: {}, clientRequestId: accion.clientRequestId }
  }
}

export function useCarrito() {
  const [estado, despachar] = useReducer(reducir, undefined, carritoVacio)

  const totales = useMemo(() => calcularTotales(estado.items), [estado.items])

  const cantidadDe = useCallback(
    (codigoInterno: string) => estado.cantidades[codigoInterno] ?? 0,
    [estado.cantidades],
  )

  const fijarCantidad = useCallback(
    (codigoInterno: string, cantidad: number) =>
      despachar({ tipo: 'fijarContador', codigoInterno, cantidad }),
    [],
  )

  const sumarAlContador = useCallback(
    (codigoInterno: string, delta: number) =>
      despachar({ tipo: 'sumarAlContador', codigoInterno, delta }),
    [],
  )

  const agregarAlCarrito = useCallback(
    (producto: ProductoParaCarrito) => despachar({ tipo: 'agregar', producto }),
    [],
  )

  const cambiarEnCarrito = useCallback(
    (clave: string, cantidad: number) => despachar({ tipo: 'cambiarEnCarrito', clave, cantidad }),
    [],
  )

  const sumarEnCarrito = useCallback(
    (clave: string, delta: number) => despachar({ tipo: 'sumarEnCarrito', clave, delta }),
    [],
  )

  const quitarDelCarrito = useCallback((clave: string) => despachar({ tipo: 'quitar', clave }), [])

  const marcarDevolucion = useCallback(
    (clave: string, devolucion: Devolucion) =>
      despachar({ tipo: 'marcarDevolucion', clave, devolucion }),
    [],
  )

  const vaciarCarrito = useCallback(
    () => despachar({ tipo: 'vaciar', clientRequestId: crypto.randomUUID() }),
    [],
  )

  return {
    items: estado.items,
    clientRequestId: estado.clientRequestId,
    totales,
    cantidadDe,
    fijarCantidad,
    sumarAlContador,
    agregarAlCarrito,
    cambiarEnCarrito,
    sumarEnCarrito,
    quitarDelCarrito,
    marcarDevolucion,
    vaciarCarrito,
  }
}

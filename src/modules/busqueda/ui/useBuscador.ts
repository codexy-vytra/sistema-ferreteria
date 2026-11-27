'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { MotorBusqueda } from '../domain/motor.puerto'
import { catalogo, type CambiosDelArticulo, type EstadoCatalogo } from './catalogo-en-memoria'

export type { CambiosDelArticulo, EstadoCatalogo }

/**
 * El catálogo y la búsqueda, para la pantalla de precios.
 *
 * El catálogo no se carga acá: vive en `catalogo-en-memoria`, afuera de la
 * pantalla, para que ir a otra sección y volver no lo vuelva a bajar. Este
 * hook lo pide al montarse y lo lee.
 *
 * Cada búsqueda es local: no hay ida y vuelta al servidor mientras se tipea,
 * que es lo único que permite que la lista se actualice en el mismo momento
 * en que la persona suelta la tecla.
 *
 * Sin nada escrito se muestra el catálogo entero: la pantalla arranca siendo
 * una lista de precios y no un cuadro vacío esperando que alguien adivine qué
 * escribir.
 *
 * El motor entra por parámetro, no importado: así esta pantalla no depende de
 * MiniSearch y se puede cambiar el motor sin tocarla.
 *
 * `claveDeSesion` identifica a quién está mirando. Si cambia, el catálogo
 * guardado se tira antes de mostrar nada: es lo que impide que un vendedor
 * vea los costos que quedaron en memoria de la sesión del dueño.
 */
export function useBuscador(crearMotor: () => MotorBusqueda, claveDeSesion: string) {
  const foto = useSyncExternalStore(catalogo.suscribir, catalogo.leer, catalogo.leerVacia)
  const [consulta, setConsulta] = useState('')
  const [seleccionado, setSeleccionado] = useState(0)

  useEffect(() => {
    catalogo.asegurar(crearMotor, claveDeSesion)
  }, [crearMotor, claveDeSesion])

  const todos = foto.articulos

  /**
   * Lo que coincide con lo escrito, o `null` si no hay nada escrito.
   *
   * Se recalcula también cuando cambia el catálogo: al llegar el resto, la
   * búsqueda que se hizo sobre el principio de la lista se vuelve a hacer
   * sobre todo, sin que nadie tenga que tipear de nuevo. Buscar son unos
   * milisegundos, así que hacerlo de nuevo no se nota.
   */
  const encontrados = useMemo(() => {
    if (consulta.trim() === '' || foto.motor === null) return null
    return foto.motor.buscar(consulta, { limite: 300 }).map((r) => r.producto)
  }, [consulta, foto])

  const buscar = useCallback((texto: string) => {
    setConsulta(texto)
    setSeleccionado(0)
  }, [])

  /** Dónde está cada artículo en la lista. */
  const posicionEnLaLista = useMemo(
    () => new Map(todos.map((a, i) => [a.codigoInterno, i])),
    [todos],
  )

  /**
   * Lo que se ve en pantalla: el resultado de la búsqueda, o todo el catálogo.
   *
   * **Buscando, el resultado se ordena como la lista y no por puntaje.** El
   * puntaje decide QUÉ aparece --para eso está el buscador-- pero no en qué
   * orden: buscando "disco diamantado" salían primero los de 9 pulgadas, y
   * en la lista los discos van de la medida más chica a la más grande.
   * Mirando una familia entera, el orden de la lista es el que deja comparar
   * una medida con la de al lado.
   */
  const visibles = useMemo(() => {
    if (encontrados === null) return todos
    return [...encontrados].sort(
      (a, b) =>
        (posicionEnLaLista.get(a.codigoInterno) ?? 0) -
        (posicionEnLaLista.get(b.codigoInterno) ?? 0),
    )
  }, [encontrados, todos, posicionEnLaLista])

  const mover = useCallback(
    (delta: number) => {
      setSeleccionado((actual) => {
        if (visibles.length === 0) return 0
        // Se frena en los extremos en vez de dar la vuelta: saltar del último
        // al primero desorienta cuando se está mirando de reojo.
        return Math.min(Math.max(actual + delta, 0), visibles.length - 1)
      })
    },
    [visibles.length],
  )

  /**
   * Deja un artículo al día en la lista y en el índice, sin recargar.
   *
   * Editar un precio no puede costar lo mismo que cargar el catálogo: con
   * 7.400 artículos eso es volver a bajar el catálogo y rearmar el índice,
   * y corrigiendo veinte precios seguidos se vuelve inusable.
   */
  const reemplazar = useCallback((cambios: CambiosDelArticulo) => catalogo.reemplazar(cambios), [])

  const limpiar = useCallback(() => {
    setConsulta('')
    setSeleccionado(0)
  }, [])

  return {
    estado: foto.estado,
    consulta,
    visibles,
    /**
     * El catálogo entero, en el orden de la lista.
     *
     * Lo necesita acomodar artículos a mano: para saber a cuántos alcanza
     * "desde este hasta el final de la categoría" hay que ver la sección
     * completa, y buscando solo se tienen los que coincidieron.
     */
    todos,
    hayBusqueda: encontrados !== null,
    seleccionado,
    buscar,
    mover,
    limpiar,
    reemplazar,
    setSeleccionado,
  }
}

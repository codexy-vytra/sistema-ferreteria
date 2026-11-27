'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  ArrowUpDown,
  ClipboardList,
  FolderTree,
  Pencil,
  Search,
  ShoppingCart,
  Sigma,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import { formatearPesos } from '@/shared/ui/formato'
import { fechaCorta, fechaLarga } from '@/shared/ui/fecha'
import { agruparParaLista, type RenglonDeLista } from '@/shared/dominio/agrupar-lista'
import { comoSeLee } from '@/shared/dominio/precio-por-cantidad'
import { precioFresco, precioVencido } from '@/shared/dominio/precio-vencido'
import { estadoDelStock, MINIMO_POR_DEFECTO } from '@/shared/dominio/semaforo-de-stock'
import { pinturaDelProducto } from '@/shared/dominio/pintura-del-producto'
import { nombreCompleto } from '@/shared/dominio/nombre-completo'
import type { ArticuloBuscable, OtroPrecio } from '../domain/articulo'
import {
  detalleDelOtroPrecio,
  etiquetaDelOtroPrecio,
  ordenarOtrosPrecios,
} from '../domain/otros-precios'
import { explicarDeDondeSaleElCosto } from '../domain/costo-que-sale'
import type { MotorBusqueda } from '../domain/motor.puerto'
import { useBuscador, type CambiosDelArticulo } from './useBuscador'

/**
 * Dónde está parado un artículo en la lista, para poder acomodarlo.
 *
 * Lo arma la tabla y no el que la usa, porque es la única que tiene el
 * catálogo entero en el orden de la lista: saber a cuántos alcanza "desde
 * este hasta el final de la categoría" es mirar la sección completa.
 */
export interface UbicacionEnLaLista {
  /** Las que ya existen, para elegir sin inventar variantes del mismo nombre. */
  categorias: string[]
  subcategorias: string[]
  /** A cuántos artículos toca cada alcance. */
  cuantos: { UNO: number; DESDE_ACA: number; SUBCATEGORIA: number; CATEGORIA: number }
}

/** Lo que la tabla necesita del carrito para poder sumarle productos. */
export interface AccesoCarrito {
  agregar: (articulo: ArticuloBuscable) => void
}

/**
 * Lista de precios del mostrador.
 *
 * Es la pantalla que se usa todo el día, con un cliente enfrente. Las
 * decisiones salen de ahí:
 *
 *  - Arranca mostrando el catálogo entero, agrupado por sección igual que la
 *    lista en papel: así se puede recorrer, no solo buscar.
 *  - Al buscar desaparecen los grupos: los resultados vienen ordenados por
 *    cuánto aciertan, y agruparlos pelearía contra ese orden.
 *  - Se dibujan solo las filas que entran en pantalla. Con 7.500 productos,
 *    pintarlas todas cuelga el navegador varios segundos.
 *  - El precio de contado va en negrita y más grande: es el que más se pregunta.
 *  - El costo solo aparece si quien mira tiene permiso; al vendedor ni siquiera
 *    se le manda desde el servidor.
 */

const ALTO_FILA = 42
const ALTO_GRUPO = 34
const ALTO_SUBGRUPO = 30

/**
 * El aire entre dos grupos que la planilla separa sin ponerles nombre.
 *
 * Es el renglón en blanco de la lista de papel, el que separa los discos
 * Patrol amarillos de los azules. Mide como una subsección sin título
 * porque es exactamente eso.
 */
const ALTO_SEPARADOR = 18

type Renglon = RenglonDeLista<ArticuloBuscable>

export function PantallaBusqueda({
  crearMotor,
  claveDeSesion,
  onEditar,
  onPuedeActualizar,
  onEditarSeccion,
  onMoverSeccion,
  onEditarSubseccion,
  onAnotar,
  onOrganizar,
  onCargarAumento,
  onVerFormulas,
  carrito,
}: {
  crearMotor: () => MotorBusqueda
  /** Quién mira. Si cambia, el catálogo guardado se tira: ver `useBuscador`. */
  claveDeSesion: string
  onEditar: (articulo: ArticuloBuscable) => void
  /**
   * Se llama una vez con la forma de dejar un artículo al día.
   *
   * El catálogo vive acá adentro y los modales que lo editan viven afuera,
   * así que el de afuera necesita una manera de avisar. La alternativa era
   * subir todo el catálogo al componente de arriba, que lo volvería a
   * dibujar entero cada vez que se abre un modal.
   */
  onPuedeActualizar?: (reemplazar: (cambios: CambiosDelArticulo) => void) => void
  /** Sin esto el anotador queda apagado: quien mira no puede anotar faltantes. */
  onAnotar?: (articulo: ArticuloBuscable) => void
  /** Sin esto no aparece el botón de acomodar: quien mira no puede editar. */
  onOrganizar?: (articulo: ArticuloBuscable, ubicacion: UbicacionEnLaLista) => void
  /**
   * Cargar un aumento de un proveedor entero.
   *
   * Vive acá y no en la pantalla de proveedores porque lo que se mira
   * mientras se carga un aumento es esta lista: el aviso del proveedor
   * llega, se carga el porcentaje y se comprueba en el acto que los precios
   * quedaron donde tienen que quedar. Sin esto no aparece el botón.
   */
  onCargarAumento?: () => void
  /**
   * Ver cómo calcula su costo cada proveedor.
   *
   * Va acá por la misma razón que el aumento: el momento en que uno se
   * pregunta de dónde sale un precio es mirando la lista, y si para
   * contestarlo hay que irse a otra pantalla, la duda queda sin contestar.
   */
  onVerFormulas?: () => void
  /** Sin esto no aparece el lápiz de la sección: quien mira no puede editar. */
  onEditarSeccion?: (subcategoria: string, cantidad: number) => void
  /**
   * Correr la categoría a otro lugar de la lista.
   *
   * Recibe las categorías en el orden en que están hoy, que es lo que la
   * pantalla de destino necesita mostrar.
   */
  onMoverSeccion?: (subcategoria: string, cantidad: number, categorias: string[]) => void
  /**
   * Sin esto no aparece el lápiz de la subsección.
   *
   * Solo llega para las subsecciones que marcó la planilla: las que la lista
   * deduce de los nombres se recalculan en cada pantalla y renombrarlas no
   * tendría dónde guardarse.
   */
  onEditarSubseccion?: (
    subcategoria: string | null,
    /** El valor guardado: con eso se encuentran los artículos a renombrar. */
    subdivision: string,
    /** El que se ve en la lista: con eso se llena el campo del diálogo. */
    comoSeVe: string,
    cantidad: number,
  ) => void
  carrito: AccesoCarrito
}) {
  // El compilador de React no puede memoizar lo que devuelve useVirtualizer:
  // la librería entrega funciones que dependen de mediciones del DOM y
  // memoizarlas congela posiciones viejas. Este componente queda fuera del
  // compilador a propósito; el resto de la aplicación sigue optimizándose.
  'use no memo'

  const {
    estado,
    consulta,
    visibles,
    todos,
    hayBusqueda,
    seleccionado,
    buscar,
    mover,
    limpiar,
    reemplazar,
    setSeleccionado,
  } = useBuscador(crearMotor, claveDeSesion)

  useEffect(() => {
    onPuedeActualizar?.(reemplazar)
  }, [onPuedeActualizar, reemplazar])

  const inputRef = useRef<HTMLInputElement>(null)
  const contenedorRef = useRef<HTMLDivElement>(null)

  const conCostos = estado.tipo === 'listo' && estado.incluyeCostos

  // El nombre de cada artículo por su código: lo usa el globo del costo que
  // sale de otro, que solo conoce el código de su medida cerrada.
  const nombrePorCodigo = useMemo(
    () => new Map(todos.map((a) => [a.codigoInterno, nombreCompleto(a.nombre, a.medida, a.marca)])),
    [todos],
  )

  // Una sola vez por dibujado y no una por fila: con 7.500 renglones, crear
  // una fecha por renglón es basura que el recolector tiene que juntar
  // mientras alguien hace scroll.
  const ahora = useMemo(() => new Date(), [])

  // Los nombres que ya existen, para que el que acomoda elija en vez de
  // tipear: tipeando salen "TORNILLOS" y "TORNILLO" como dos categorías.
  const nombresQueExisten = useMemo(() => {
    const categorias = new Set<string>()
    const subcategorias = new Set<string>()
    for (const a of todos) {
      if (a.subcategoria) categorias.add(a.subcategoria)
      if (a.subdivision) subcategorias.add(a.subdivision)
    }
    const ordenar = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b, 'es'))
    return { categorias: ordenar(categorias), subcategorias: ordenar(subcategorias) }
  }, [todos])

  /**
   * Las categorías en el orden en que están hoy.
   *
   * En ese orden y no alfabético: al elegir dónde poner una, lo que uno
   * busca es el vecino, y el vecino se encuentra mirando la lista como es.
   */
  const categoriasEnOrden = useMemo(() => {
    const vistas: string[] = []
    const yaEsta = new Set<string>()
    for (const a of todos) {
      if (a.subcategoria && !yaEsta.has(a.subcategoria)) {
        yaEsta.add(a.subcategoria)
        vistas.push(a.subcategoria)
      }
    }
    return vistas
  }, [todos])

  /** Dónde está parado un artículo, para saber a cuántos alcanza cada opción. */
  const ubicacionDe = useCallback(
    (articulo: ArticuloBuscable): UbicacionEnLaLista => {
      const deLaSeccion = todos.filter((a) => a.subcategoria === articulo.subcategoria)
      const donde = deLaSeccion.findIndex((a) => a.codigoInterno === articulo.codigoInterno)
      return {
        ...nombresQueExisten,
        cuantos: {
          UNO: 1,
          DESDE_ACA: donde === -1 ? 1 : deLaSeccion.length - donde,
          SUBCATEGORIA: deLaSeccion.filter((a) => a.subdivision === articulo.subdivision).length,
          CATEGORIA: deLaSeccion.length,
        },
      }
    },
    [todos, nombresQueExisten],
  )

  // La grilla se define una sola vez y la usan el encabezado y todas las filas:
  // así las columnas quedan alineadas sin repetir los anchos.
  //
  // El número de la columna del producto está al lado de la lista y no
  // escrito a mano en cada lugar que lo necesita: al sacar la columna de la
  // marca, los títulos de sección siguieron apuntando a la cuarta y
  // quedaron sobre la medida.
  const columnas = useMemo(
    () =>
      [
        '5.25rem', // código interno y el del proveedor, uno abajo del otro
        '6.5rem', // proveedor
        'minmax(22rem, 1fr)', // producto: nunca más angosto que esto
        '5rem', // medida
        '4.5rem', // stock
        '7rem', // efectivo
        conCostos ? '6rem' : null, // costo
        '6.5rem', // lista
        '4.75rem', // última modificación del precio
        '14rem', // acciones
      ]
        .filter(Boolean)
        .join(' '),
    [conCostos],
  )

  /** En qué columna arranca el nombre del producto, contando desde uno. */
  const columnaDelProducto = 3

  /**
   * Los renglones que se dibujan: los productos y sus encabezados.
   *
   * **Buscando también se agrupa.** Buscar "T1" trae los autoperforantes de
   * todas las medidas, y de corrido no hay forma de saber cuál es cuál: el
   * encabezado de la sección es justamente lo que lo dice. El orden también
   * es el de la lista --ver `visibles`-- así que las secciones salen
   * enteras, sin repetirse.
   *
   * Los renglones en blanco entre grupos se dibujan también al buscar.
   * Buscando una familia entera --"bandas"-- el resultado trae los bloques
   * completos, y ahí el hueco entre las de 457 y las de 533 es justamente
   * lo que las separa.
   */
  const renglones = useMemo<Renglon[]>(() => agruparParaLista(visibles), [visibles])

  // La directiva 'use no memo' de arriba ya saca este componente del
  // compilador, que es lo que el aviso pide. La regla lo marca igual, así que
  // se silencia acá con el motivo a la vista en vez de dejar un warning
  // permanente que termine tapando a uno nuevo.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: renglones.length,
    getScrollElement: () => contenedorRef.current,
    estimateSize: (i) => {
      const tipo = renglones[i]?.tipo
      if (tipo === 'seccion') return ALTO_GRUPO
      if (tipo === 'subseccion') return ALTO_SUBGRUPO
      if (tipo === 'separador') return ALTO_SEPARADOR
      return ALTO_FILA
    },
    // Unas filas de más arriba y abajo: el scroll rápido no deja huecos en
    // blanco mientras se pintan las nuevas.
    overscan: 14,
  })

  useEffect(() => {
    if (estado.tipo === 'listo') inputRef.current?.focus()
  }, [estado.tipo])

  // Mantiene a la vista el producto seleccionado al moverse con las flechas.
  useEffect(() => {
    const fila = renglones.findIndex((r) => r.tipo === 'articulo' && r.indice === seleccionado)
    if (fila >= 0) virtual.scrollToIndex(fila, { align: 'auto' })
  }, [seleccionado, renglones, virtual])

  function alTeclear(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      mover(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      mover(-1)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      limpiar()
    } else if (e.key === 'Enter' && visibles[seleccionado]) {
      e.preventDefault()
      onEditar(visibles[seleccionado])
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Mas aire arriba que abajo: el buscador queda pegado a la barra de
          la aplicacion y, al enfocarlo, el anillo azul se come lo poco que
          habia. */}
      <div className="shrink-0 border-b border-[var(--color-borde)] bg-[var(--color-superficie)] px-4 pb-3 pt-5">
        <div className="flex items-start gap-3">
          <div className="relative flex-1">
            <Search
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-texto-suave)]"
            />
            <input
              ref={inputRef}
              type="search"
              value={consulta}
              onChange={(e) => buscar(e.target.value)}
              onKeyDown={alTeclear}
              disabled={estado.tipo !== 'listo'}
              placeholder={
                estado.tipo === 'listo'
                  ? 'Buscá por nombre o código…   ej: caño 1/2 · anafe · 2513'
                  : 'Cargando el catálogo…'
              }
              aria-label="Buscar productos"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border-2 border-[var(--color-borde)] bg-[var(--color-fondo)] py-2.5 pl-11 pr-4 text-lg outline-none transition-colors duration-150 placeholder:text-[var(--color-texto-suave)] focus:border-[var(--color-acento)] disabled:opacity-60"
            />
          </div>

          {onVerFormulas && (
            <button
              type="button"
              onClick={onVerFormulas}
              title="Cómo calcula su costo cada proveedor"
              className="flex h-[3.0625rem] shrink-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-[var(--color-borde)] px-4 text-sm font-medium transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              <Sigma size={16} aria-hidden="true" />
              Fórmulas
            </button>
          )}

          {onCargarAumento && (
            <button
              type="button"
              onClick={onCargarAumento}
              title="Cargar un aumento de un proveedor entero"
              className="flex h-[3.0625rem] shrink-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-[var(--color-borde)] px-4 text-sm font-medium transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              <TrendingUp size={16} aria-hidden="true" />
              Cargar aumento
            </button>
          )}
        </div>
        <Estado
          estado={estado}
          cantidad={visibles.length}
          hayBusqueda={hayBusqueda}
          consulta={consulta}
        />
      </div>

      {/*
        El encabezado va ADENTRO del contenedor que scrollea, no afuera.
        Cuando la tabla no entra a lo ancho —con el carrito abierto, por
        ejemplo— los títulos tienen que correrse junto con las columnas; si
        quedan afuera, se desalinean. Queda pegado arriba al scrollear vertical.
      */}
      <div ref={contenedorRef} className="min-h-0 flex-1 overflow-auto" tabIndex={-1}>
        <div
          role="row"
          style={{ gridTemplateColumns: columnas }}
          className="sticky top-0 z-10 grid min-w-max items-center gap-2 border-b border-[var(--color-borde)] bg-[var(--color-superficie-2)] px-4 py-2 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--color-texto-suave)]"
        >
          {/* Las tres primeras se leen de arriba abajo buscando una, así
              que arrancan todas en el mismo borde. Las de la derecha son
              datos sueltos de cada artículo y van centradas: con la columna
              angosta, alineadas a un costado quedan todas pegadas al mismo
              lado y la fila se lee partida en dos. */}
          <span>Código</span>
          <span>Proveedor</span>
          <span>Producto</span>
          <span className="text-center">Medida</span>
          <span className="text-center">Stock</span>
          <span className="text-center">Efectivo</span>
          {conCostos && <span className="text-center">Costo</span>}
          <span className="text-center">Lista</span>
          <span className="text-center" title="Última vez que cambió el precio">
            Actualizado
          </span>
          <span className="text-center">Acciones</span>
        </div>

        {renglones.length === 0 ? (
          <Vacio estado={estado} consulta={consulta} />
        ) : (
          <div
            style={{ height: virtual.getTotalSize(), position: 'relative' }}
            className="min-w-max"
          >
            {virtual.getVirtualItems().map((v) => {
              const r = renglones[v.index]
              if (!r) return null

              const posicion = {
                position: 'absolute' as const,
                top: 0,
                left: 0,
                width: '100%',
                height: v.size,
                transform: `translateY(${v.start}px)`,
              }

              if (r.tipo === 'seccion') {
                return (
                  <div
                    key={r.clave}
                    style={{ ...posicion, gridTemplateColumns: columnas }}
                    className="seccion-de-lista group/seccion grid items-center gap-2 border-y border-[var(--color-borde)] px-4"
                  >
                    {/* El título empieza donde empieza el nombre del
                        producto, no al borde de la pantalla. Recorrer la
                        lista es leer esa columna: obligar a saltar a la
                        izquierda para ver de qué rubro es cansa la vista. */}
                    <span
                      style={{ gridColumn: `${columnaDelProducto} / -1` }}
                      className="flex min-w-0 items-center gap-2.5"
                    >
                      <h2 className="truncate text-[0.9375rem] font-bold uppercase tracking-wide">
                        {r.nombre}
                      </h2>
                      <span className="tabular shrink-0 rounded-full bg-[var(--color-superficie)]/70 px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--color-texto-suave)]">
                        {r.cantidad}
                      </span>
                      {onEditarSeccion && r.subcategoria !== null && (
                        <button
                          type="button"
                          onClick={() => onEditarSeccion(r.subcategoria!, r.cantidad)}
                          title="Modificar el nombre de la sección"
                          aria-label={`Modificar el nombre de la sección ${r.nombre}`}
                          className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] opacity-0 transition-opacity duration-150 group-hover/seccion:opacity-100 hover:bg-[var(--color-superficie)] hover:text-[var(--color-texto)] focus-visible:opacity-100"
                        >
                          <Pencil size={12} aria-hidden="true" />
                        </button>
                      )}
                      {onMoverSeccion && r.subcategoria !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            onMoverSeccion(r.subcategoria!, r.cantidad, categoriasEnOrden)
                          }
                          title="Mover la categoría a otro lugar de la lista"
                          aria-label={`Mover la categoría ${r.nombre} a otro lugar de la lista`}
                          className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] opacity-0 transition-opacity duration-150 group-hover/seccion:opacity-100 hover:bg-[var(--color-superficie)] hover:text-[var(--color-texto)] focus-visible:opacity-100"
                        >
                          <ArrowUpDown size={12} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </div>
                )
              }

              // El hueco que la planilla deja entre dos grupos sin título.
              // Nada adentro: el espacio es todo lo que dice, y es lo que la
              // lista de papel usa para separar los discos amarillos de los
              // azules. `aria-hidden` porque para quien escucha la lista un
              // espacio no significa nada.
              if (r.tipo === 'separador') {
                return (
                  <div
                    key={r.clave}
                    aria-hidden="true"
                    style={posicion}
                    className="separador-de-grupo"
                  />
                )
              }

              if (r.tipo === 'subseccion') {
                return (
                  <div
                    key={r.clave}
                    style={{ ...posicion, gridTemplateColumns: columnas }}
                    className="subseccion-de-lista group/sub grid items-center gap-2 px-4"
                  >
                    <span
                      style={{ gridColumn: `${columnaDelProducto} / -1` }}
                      className="flex min-w-0 items-center gap-2"
                    >
                      {/* Una rayita en vez de un bloque de color.
                          La sección es una barra teñida de lado a lado; la
                          subsección, un renglón casi transparente con una
                          marca al costado del título. Así se distinguen de
                          lejos, sin leer: una corta la lista, la otra la
                          ordena por dentro. */}
                      <span
                        aria-hidden="true"
                        className="h-px w-3 shrink-0 rounded-full"
                        style={{ background: 'var(--color-borde-fuerte)' }}
                      />
                      <h3
                        className="tabular truncate text-xs font-bold uppercase tracking-[0.08em]"
                        style={{ color: 'var(--color-texto-suave)' }}
                      >
                        {r.nombre}
                      </h3>
                      {onEditarSubseccion && (
                        <button
                          type="button"
                          onClick={() =>
                            onEditarSubseccion(r.subcategoria, r.subdivision, r.nombre, r.cantidad)
                          }
                          title="Modificar el nombre de la subsección"
                          aria-label={`Modificar el nombre de la subsección ${r.nombre}`}
                          className="grid size-5 shrink-0 cursor-pointer place-items-center rounded text-[var(--color-texto-suave)] opacity-0 transition-opacity duration-150 group-hover/sub:opacity-100 hover:bg-[var(--color-superficie)] hover:text-[var(--color-texto)] focus-visible:opacity-100"
                        >
                          <Pencil size={10} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </div>
                )
              }

              const p = r.articulo
              const elegido = r.indice === seleccionado
              // El color que la planilla le puso al renglón, tal cual. Pinta
              // SOLO la celda del nombre: pintando la fila entera, el precio
              // y el costo --que ya tienen su propio color-- quedaban encima
              // de un fondo distinto en cada renglón y se leían peor.
              const pintura = pinturaDelProducto(p.color, p.colorLetra)

              return (
                <div
                  key={r.clave}
                  style={{ ...posicion, gridTemplateColumns: columnas }}
                  role="row"
                  aria-selected={elegido}
                  onMouseEnter={() => setSeleccionado(r.indice)}
                  className={`grid items-center gap-2 border-b border-[var(--color-borde-fuerte)] px-4 ${
                    elegido
                      ? 'bg-[var(--color-acento-suave)]'
                      : r.indice % 2 === 0
                        ? 'fila-de-lista'
                        : 'fila-de-lista-alterna'
                  } ${p.activo ? '' : 'opacity-55'}`}
                >
                  <CeldaCodigo articulo={p} />

                  <span
                    className="truncate text-xs text-[var(--color-texto-suave)]"
                    title={p.grupo ?? ''}
                  >
                    {p.grupo ?? '—'}
                  </span>

                  {/* La celda se pinta de punta a punta de la columna, con
                      el margen negativo compensando el relleno: así el
                      nombre queda en el mismo lugar esté pintado o no, y la
                      columna se sigue leyendo de un vistazo. */}
                  <span
                    className="-mx-1.5 flex min-w-0 items-center gap-1.5 self-stretch px-1.5 text-sm"
                    style={
                      pintura ? { background: pintura.fondo, color: pintura.letra } : undefined
                    }
                    title={nombreCompleto(p.nombre, p.medida, p.marca)}
                  >
                    <span className="truncate">{nombreCompleto(p.nombre, p.medida, p.marca)}</span>
                    {!p.activo && (
                      <span className="ml-2 rounded px-1 py-0.5 text-[0.625rem] uppercase ring-1 ring-[var(--color-borde)]">
                        sin precio
                      </span>
                    )}
                  </span>

                  <span className="tabular truncate text-center text-xs text-[var(--color-texto-suave)]">
                    {p.medida ?? '—'}
                  </span>

                  <CeldaStock articulo={p} />

                  <CeldaPrecio
                    precio={p.precioEfectivo}
                    unidades={p.unidadesPorPrecio}
                    otros={paraElGlobo(p.otrosPrecios, 'precioEfectivo')}
                    className="text-base font-bold text-[var(--color-efectivo)]"
                    color="text-[var(--color-efectivo)]"
                  />

                  {conCostos && (
                    <CeldaPrecio
                      precio={p.costo}
                      unidades={p.unidadesPorPrecio}
                      otros={paraElGlobo(p.otrosPrecios, 'costo')}
                      saleDe={explicarDeDondeSaleElCosto(p, (c) => nombrePorCodigo.get(c))}
                      className="text-xs text-[var(--color-texto-suave)]"
                      color="text-[var(--color-texto-suave)]"
                    />
                  )}

                  <CeldaPrecio
                    precio={p.precioLista}
                    unidades={p.unidadesPorPrecio}
                    otros={paraElGlobo(p.otrosPrecios, 'precioLista')}
                    className="text-sm text-[var(--color-lista)]"
                    color="text-[var(--color-lista)]"
                  />

                  <CeldaFecha cuando={p.precioActualizadoEn} ahora={ahora} />

                  <Acciones
                    articulo={p}
                    onEditar={onEditar}
                    onAnotar={onAnotar}
                    onOrganizar={onOrganizar ? (a) => onOrganizar(a, ubicacionDe(a)) : undefined}
                    carrito={carrito}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-[var(--color-borde)] px-4 py-2 text-center text-xs text-[var(--color-texto-suave)]">
        <Tecla>↑</Tecla> <Tecla>↓</Tecla> para moverte · <Tecla>Enter</Tecla> para modificar ·{' '}
        <Tecla>Esc</Tecla> para limpiar
      </footer>
    </div>
  )
}

/**
 * Las acciones de cada fila, en el orden en que se usan.
 *
 * Modificar y anotar son botones de icono solo: repetidos 7.500 veces, un
 * texto al lado los volvería ruido. El significado aparece al pasar el mouse.
 *
 * El carrito va último y es el único con color de fondo: es la acción que se
 * repite todo el día y tiene que encontrarse sin mirar.
 */
function Acciones({
  articulo,
  onEditar,
  onAnotar,
  onOrganizar,
  carrito,
}: {
  articulo: ArticuloBuscable
  onEditar: (articulo: ArticuloBuscable) => void
  onAnotar?: (articulo: ArticuloBuscable) => void
  onOrganizar?: (articulo: ArticuloBuscable) => void
  carrito: AccesoCarrito
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={() => onEditar(articulo)}
        aria-label={`Modificar datos de ${articulo.nombre}`}
        title="Modificar datos"
        className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-acento)]"
      >
        <Pencil size={14} aria-hidden="true" />
      </button>

      {onOrganizar && (
        <button
          type="button"
          onClick={() => onOrganizar(articulo)}
          aria-label={`Acomodar ${articulo.nombre} en la lista`}
          title="Acomodar en la lista: categoría y subcategoría"
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-acento)]"
        >
          <FolderTree size={14} aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        onClick={() => onAnotar?.(articulo)}
        disabled={!onAnotar}
        aria-label={`Anotar ${articulo.nombre} para pedir al proveedor`}
        title={
          onAnotar ? 'Anotar para pedir al proveedor' : 'Tu usuario no puede anotar para pedir'
        }
        className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-acento)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
      >
        <ClipboardList size={14} aria-hidden="true" />
      </button>

      {/* Sin selector de cantidad acá: se agrega de a uno y la cantidad se
          corrige en el carrito, que es donde se mira antes de cobrar. En la
          lista eran siete mil cajitas en cero, una por renglón, compitiendo
          con el precio por la atención. */}
      <button
        type="button"
        onClick={() => carrito.agregar(articulo)}
        aria-label={`Agregar ${articulo.nombre} al carrito`}
        title="Agregar al carrito"
        className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md bg-[var(--color-efectivo)] text-white transition-opacity duration-150 hover:opacity-85"
      >
        <ShoppingCart size={14} aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * El código interno, con los códigos de proveedor al pasar el mouse.
 *
 * La planilla dejó esos códigos metidos adentro del nombre. Mostrarlos ahí
 * ensuciaba la lista; sacarlos del todo habría perdido un dato que hace falta
 * para pedirle el artículo al proveedor. Quedan acá, a un gesto de distancia.
 *
 * Se usa el `title` del navegador y no un globo propio: la lista tiene scroll
 * y recorta lo que se sale, así que un globo en la última fila quedaría
 * cortado justo cuando se lo necesita.
 */
/**
 * El código, en dos renglones.
 *
 * Arriba el interno, que es el de la ferretería. Abajo, más chico, **el del
 * proveedor al que se le compra**: es el que hay que cantarle al pedirlo, y
 * el único que le sirve a alguien de afuera.
 *
 * Si el artículo trae más de un código, los demás aparecen al pasar el mouse.
 * Mostrarlos todos en la fila no entra, y el que importa es el del proveedor
 * principal.
 */
/**
 * Cuándo se actualizó el precio.
 *
 * Día y mes a la vista, y el año al pasar el mouse. El año importa más de lo
 * que parece: "14 de julio" se lee reciente y puede ser del año pasado, que
 * es justo el precio que no hay que cantar sin mirar.
 *
 * En rojo cuando pasó un mes. No es una alarma: el precio se sigue pudiendo
 * cantar, pero conviene confirmarlo con la lista del proveedor antes. Con
 * 7.500 renglones, nadie va a hacer la cuenta renglón por renglón.
 *
 * El globo se dibuja con CSS y no con `title` del navegador: el del navegador
 * tarda un segundo largo en aparecer y en el mostrador, con un cliente
 * enfrente, ese segundo no existe.
 */
/**
 * La fecha del último cambio de precio.
 *
 * Verde si es de esta quincena, roja si pasó el mes, gris en el medio. La
 * fecha entera --con el año-- aparece al pasar por encima: "11 de oct"
 * alcanza para mirar de reojo, pero para decidir si confirmar un precio
 * hace falta saber de qué año es.
 */
/**
 * Un globo que aparece al pasar el mouse, con lo que no entra en la celda.
 *
 * Se dibuja con CSS y no con el `title` del navegador: el del navegador
 * tarda un segundo largo en aparecer y en el mostrador, con un cliente
 * enfrente, ese segundo no existe.
 *
 * Se va a `document.body` con posición fija en vez de posicionarse con CSS
 * adentro de la celda. La lista entera vive en un contenedor con scroll, y
 * ahí cualquier cosa posicionada se recorta contra el borde: el globo de la
 * última columna se cortaba por la derecha.
 */
function ConGlobo({
  dice,
  className,
  children,
}: {
  dice: ReactNode
  className?: string
  children: ReactNode
}) {
  const [globo, setGlobo] = useState<{ x: number; y: number; abajo: boolean } | null>(null)

  /**
   * Corre el globo para adentro si se sale de la ventana.
   *
   * Se mide DESPUÉS de dibujarlo en vez de suponerle un ancho: el texto
   * cambia --"de esta quincena" lo hace veinte píxeles más largo-- y con un
   * ancho supuesto de menos se sigue saliendo, que es lo que pasaba.
   */
  const acomodar = useCallback((nodo: HTMLSpanElement | null) => {
    if (!nodo) return
    const caja = nodo.getBoundingClientRect()
    const sobraDerecha = caja.right - (window.innerWidth - AIRE_AL_BORDE)
    const faltaIzquierda = AIRE_AL_BORDE - caja.left
    const correr = sobraDerecha > 0 ? -sobraDerecha : faltaIzquierda > 0 ? faltaIzquierda : 0
    if (correr !== 0) nodo.style.left = `${caja.left + caja.width / 2 + correr}px`
  }, [])

  function alEntrar(e: React.MouseEvent<HTMLSpanElement>) {
    const caja = e.currentTarget.getBoundingClientRect()
    setGlobo({
      x: caja.left + caja.width / 2,
      y: caja.top,
      // Arriba de todo no entra arriba: se da vuelta.
      abajo: caja.top < ALTO_DEL_GLOBO,
    })
  }

  return (
    <span
      className={className ?? 'flex justify-center'}
      onMouseEnter={alEntrar}
      onMouseLeave={() => setGlobo(null)}
    >
      {children}

      {globo !== null &&
        createPortal(
          <span
            ref={acomodar}
            role="tooltip"
            style={{
              position: 'fixed',
              left: globo.x,
              top: globo.abajo ? globo.y + ALTO_DEL_GLOBO : globo.y - 6,
              transform: `translate(-50%, ${globo.abajo ? '0' : '-100%'})`,
            }}
            className="pointer-events-none z-50 whitespace-nowrap rounded-md border border-[var(--color-borde-fuerte)] bg-[var(--color-superficie)] px-2 py-1 text-[0.6875rem] text-[var(--color-texto)] shadow-lg"
          >
            {dice}
          </span>,
          document.body,
        )}
    </span>
  )
}

/** Cuánto baja el globo cuando no entra arriba de la celda. */
const ALTO_DEL_GLOBO = 28

/** Lo que se deja entre el globo y el borde de la ventana. */
const AIRE_AL_BORDE = 8

function CeldaFecha({ cuando, ahora }: { cuando: string | null; ahora: Date }) {
  if (!cuando) {
    return (
      <span className="tabular truncate text-center text-xs text-[var(--color-texto-suave)]">
        —
      </span>
    )
  }

  const vencido = precioVencido(cuando, ahora)
  const fresco = precioFresco(cuando, ahora)

  return (
    <ConGlobo
      dice={
        <>
          {fechaLarga(cuando)}
          {vencido && <span className="ml-1 text-[var(--color-error)]">· hace más de un mes</span>}
          {fresco && <span className="ml-1 text-[var(--color-exito)]">· de esta quincena</span>}
        </>
      }
    >
      <span
        className={`tabular cursor-help truncate text-center text-xs ${
          vencido
            ? 'font-medium text-[var(--color-error)]'
            : fresco
              ? 'font-medium text-[var(--color-exito)]'
              : 'text-[var(--color-texto-suave)]'
        }`}
      >
        {fechaCorta(cuando)}
      </span>
    </ConGlobo>
  )
}

function CeldaCodigo({ articulo }: { articulo: ArticuloBuscable }) {
  const otros = articulo.codigosExternos.filter((c) => c !== articulo.codigoDelProveedor)
  const hayOtros = otros.length > 0

  return (
    <span className="flex min-w-0 flex-col justify-center leading-tight">
      <span className="tabular truncate text-xs">{articulo.codigoInterno}</span>
      {articulo.codigoDelProveedor ? (
        <span
          // En color, no en gris: es el código que hay que cantarle al
          // proveedor para pedir el artículo, y a un metro de la pantalla el
          // gris chico se confunde con el código interno de arriba.
          className="tabular truncate text-[0.625rem] font-medium text-[var(--color-acento)]"
          title={
            hayOtros
              ? `Código del proveedor: ${articulo.codigoDelProveedor}. Otros: ${otros.join(' · ')}`
              : `Código del proveedor: ${articulo.codigoDelProveedor}`
          }
        >
          {articulo.codigoDelProveedor}
        </span>
      ) : (
        hayOtros && (
          <span
            // Del mismo color que el del proveedor: sigue siendo el código
            // con el que se pide el artículo, aunque todavía no sepamos de
            // qué proveedor es. El título lo aclara.
            className="tabular truncate text-[0.625rem] font-medium text-[var(--color-acento)]"
            title={`Códigos anotados, sin proveedor asignado: ${otros.join(' · ')}`}
          >
            {otros[0]}
          </span>
        )
      )}
    </span>
  )
}

function Tecla({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-[var(--color-borde)] bg-[var(--color-superficie-2)] px-1.5 py-0.5 font-sans text-[0.6875rem]">
      {children}
    </kbd>
  )
}

function Estado({
  estado,
  cantidad,
  hayBusqueda,
  consulta,
}: {
  estado: ReturnType<typeof useBuscador>['estado']
  cantidad: number
  hayBusqueda: boolean
  consulta: string
}) {
  let texto: string
  let tono = 'text-[var(--color-texto-suave)]'

  if (estado.tipo === 'cargando') {
    texto = 'Cargando el catálogo…'
  } else if (estado.tipo === 'error') {
    texto = estado.mensaje
    tono = 'text-[var(--color-error)]'
  } else if (!estado.completo) {
    // Se ve y se busca solo en el principio de la lista: hay que decirlo,
    // o un "no hay resultados" se lee como que el artículo no existe.
    const parte = `los primeros ${estado.cargados.toLocaleString('es-AR')} de ${estado.total.toLocaleString('es-AR')}`
    texto = hayBusqueda
      ? `${cantidad} ${cantidad === 1 ? 'resultado' : 'resultados'} entre ${parte} · cargando el resto…`
      : `Mostrando ${parte} productos · cargando el resto…`
  } else if (!hayBusqueda) {
    texto = `${estado.total.toLocaleString('es-AR')} productos`
  } else {
    texto = `${cantidad} ${cantidad === 1 ? 'resultado' : 'resultados'} para “${consulta}”`
  }

  return (
    <p aria-live="polite" className={`mt-2 text-xs ${tono}`}>
      {texto}
    </p>
  )
}

function Vacio({
  estado,
  consulta,
}: {
  estado: ReturnType<typeof useBuscador>['estado']
  consulta: string
}) {
  const Icono = estado.tipo === 'error' ? TriangleAlert : Search

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
      <Icono
        size={36}
        aria-hidden="true"
        className={
          estado.tipo === 'error' ? 'text-[var(--color-error)]' : 'text-[var(--color-borde-fuerte)]'
        }
      />
      <p className="max-w-sm text-sm text-[var(--color-texto-suave)]">
        {estado.tipo === 'error'
          ? estado.mensaje
          : estado.tipo === 'cargando'
            ? 'Cargando el catálogo…'
            : !estado.completo
              ? `Todavía no llegó el catálogo entero. En un momento se busca “${consulta}” en todo.`
              : `Ningún producto coincide con “${consulta}”. Probá con menos palabras o parte del código.`}
      </p>
    </div>
  )
}

/**
 * Cuánto hay, y con qué urgencia hay que reponerlo.
 *
 * El número va en color según su propio mínimo para pedir, que lo pone cada
 * artículo: de una bolsa de cemento quedarse con veinte es normal y de un
 * inodoro es muchísimo, así que un umbral único no sirve para nada.
 *
 * Rojo es que no queda, naranja que hay que pedirlo. El que no se cuenta
 * --el cable por metro, la arena-- muestra una raya y no un cero: decirle
 * cero al vendedor le haría negar algo que sí hay.
 */
function CeldaStock({ articulo }: { articulo: ArticuloBuscable }) {
  const estado = estadoDelStock(articulo)

  if (estado === 'sin-control') {
    return (
      <span
        className="tabular text-center text-xs text-[var(--color-texto-suave)]"
        title="No se cuenta por unidad"
      >
        —
      </span>
    )
  }

  const pinta =
    estado === 'agotado'
      ? 'font-semibold text-[var(--color-error)]'
      : estado === 'a-pedir'
        ? 'font-semibold text-[var(--color-alerta)]'
        : 'text-[var(--color-texto)]'

  return (
    <ConGlobo
      dice={
        estado === 'agotado'
          ? 'Sin stock'
          : `Mínimo para pedir: ${articulo.stockMinimo || MINIMO_POR_DEFECTO}`
      }
    >
      <span className={`tabular cursor-help text-center text-sm ${pinta}`}>{articulo.stock}</span>
    </ConGlobo>
  )
}

/** Un renglón del globo de precios: "por caja  $ 6.140  ×200". */
interface OtroPrecioEnElGlobo {
  etiqueta: string
  detalle: string | null
  monto: string
}

/**
 * Los otros precios del artículo, con el monto de la columna que toca.
 *
 * Cada columna --efectivo, costo, lista-- muestra en su globo la misma
 * lista de cantidades con su propio monto. Un costo que la planilla no trae
 * no se muestra: un renglón con "—" en un globo se lee como un error.
 */
function paraElGlobo(
  otros: readonly OtroPrecio[],
  cual: 'precioEfectivo' | 'precioLista' | 'costo',
): OtroPrecioEnElGlobo[] {
  return ordenarOtrosPrecios(otros).flatMap((o) => {
    const monto = o[cual]
    if (monto === null) return []
    return [{ etiqueta: etiquetaDelOtroPrecio(o), detalle: detalleDelOtroPrecio(o), monto }]
  })
}

/**
 * El precio de siempre, con los de las otras cantidades al pasar el mouse.
 *
 * La bulonería y la tornillería se venden a varias cantidades --por 10, por
 * 100, por caja, por kilo-- y son el mismo artículo. Antes salían como
 * renglones iguales con precios que se llevan diez o veinte veces, y había
 * que acordarse de cuál era cuál.
 *
 * A la vista va **el de siempre**, el que se canta en el mostrador. Los
 * otros se consultan cada tanto --cuando alguien lleva cantidad-- y para eso
 * alcanza el globo, el mismo que usa la fecha. Un "+" chico al lado avisa
 * que hay más: sin él, nada dice que ese precio esconde otros.
 *
 * El "×10" se escribe pegado al precio en vez de en su propia columna: solo
 * lo necesita la tornillería, y una columna vacía en 7.000 filas para servir
 * a 200 no se paga.
 */
function CeldaPrecio({
  precio,
  unidades,
  otros,
  saleDe = null,
  className,
  color,
}: {
  precio: string | null
  unidades: number | null
  otros: readonly OtroPrecioEnElGlobo[]
  /**
   * De dónde sale, si es un costo que no se carga a mano.
   *
   * Va en rojo, como la celda de la planilla: es el aviso de que ese número
   * no se toca, se toca la medida cerrada.
   */
  saleDe?: string | null
  className: string
  /**
   * El color de la cifra, suelto.
   *
   * Va aparte de `className` porque ése trae también el tamaño, y el globo
   * usa uno propio: juntándolos quedaban dos `text-*` peleando y cuál gana
   * lo decide el orden del CSS, no el de la cadena.
   */
  color: string
}) {
  if (precio === null) {
    return <span className="tabular text-center text-xs text-[var(--color-texto-suave)]">—</span>
  }

  const porCuantas = comoSeLee(unidades)
  const cifra = (
    <span
      className={`tabular text-center ${className} ${
        saleDe ? 'rounded bg-[var(--color-error)]/15 px-1 !text-[var(--color-error)]' : ''
      }`}
    >
      {porCuantas && (
        <span className="mr-1 align-baseline text-[0.625rem] font-medium text-[var(--color-texto-suave)]">
          {porCuantas}
        </span>
      )}
      {formatearPesos(precio)}
    </span>
  )

  if (otros.length === 0 && !saleDe) return <span className="flex justify-center">{cifra}</span>

  return (
    <ConGlobo
      dice={
        <span className="grid grid-cols-[auto_auto_auto] items-baseline gap-x-1.5 gap-y-0.5">
          {saleDe && (
            <span className="col-span-3 mb-0.5 text-[var(--color-error)]">
              Sale de {saleDe}
            </span>
          )}
          {otros.map((o) => (
            <span key={o.etiqueta} className="contents">
              <span className="text-[var(--color-texto-suave)]">{o.etiqueta}</span>
              <span className={`tabular text-right text-sm font-semibold ${color}`}>
                {formatearPesos(o.monto)}
              </span>
              <span className="text-[0.625rem] text-[var(--color-texto-suave)]">
                {o.detalle ?? ''}
              </span>
            </span>
          ))}
        </span>
      }
    >
      <span className="inline-flex cursor-help items-baseline gap-1">
        {cifra}
        {otros.length > 0 && (
          <span
            aria-label={otros.length === 1 ? 'Un precio más' : `${otros.length} precios más`}
            className="rounded px-1 text-[0.625rem] font-bold leading-4 text-[var(--color-texto-suave)] ring-1 ring-[var(--color-borde-fuerte)]"
          >
            +
          </span>
        )}
      </span>
    </ConGlobo>
  )
}

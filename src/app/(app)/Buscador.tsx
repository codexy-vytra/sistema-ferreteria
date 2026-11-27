'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardCheck, ShoppingCart, X } from 'lucide-react'
import { MotorMiniSearch } from '@/modules/busqueda/infrastructure/minisearch.motor'
import { PantallaBusqueda, type UbicacionEnLaLista } from '@/modules/busqueda/ui/PantallaBusqueda'
import type { CambiosDelArticulo } from '@/modules/busqueda/ui/useBuscador'
import type { ArticuloBuscable } from '@/modules/busqueda/domain/articulo'
import {
  ModalEditarProducto,
  type CostoQueSaleDeOtro,
} from '@/modules/catalogo/ui/ModalEditarProducto'
import { articuloDelCatalogo } from '@/modules/busqueda/ui/catalogo-en-memoria'
import { explicarDeDondeSaleElCosto } from '@/modules/busqueda/domain/costo-que-sale'
import { nombreCompleto } from '@/shared/dominio/nombre-completo'
import { ModalRenombrarSeccion } from '@/modules/catalogo/ui/ModalRenombrarSeccion'
import { ModalOrganizar } from '@/modules/catalogo/ui/ModalOrganizar'
import { ModalMoverCategoria } from '@/modules/catalogo/ui/ModalMoverCategoria'
import { ModalAnotarFaltante } from '@/modules/faltantes/ui/ModalAnotarFaltante'
import { ModalAumento } from '@/modules/precios/ui/ModalAumento'
import { ModalFormulas } from '@/modules/precios/ui/ModalFormulas'
import type { FormulaListada } from '@/modules/precios/application/formulas-de-proveedores'
import type { ProveedorElegible } from '@/modules/faltantes/contratos'
import { PanelCarrito } from '@/modules/ventas/ui/PanelCarrito'
import { ModalCobro } from '@/modules/ventas/ui/ModalCobro'
import { useCarrito } from '@/modules/ventas/ui/useCarrito'
import type { MedioPago, RespuestaVenta } from '@/modules/ventas/contratos'
import {
  acomodarEnLaLista,
  guardarFormulaDeProveedor,
  guardarProducto,
  moverCategoriaDeLugar,
  renombrarSeccion,
  renombrarSubseccion,
  verFormulas,
} from './acciones'
import { anotarParaPedir, calcularAumentoDeProveedor, cargarAumento } from './proveedores/acciones'

/**
 * Punto de composición de la pantalla de precios.
 *
 * Acá se eligen las piezas concretas —el motor MiniSearch, la Server Action
 * que guarda— y se las conecta. La tabla, el formulario de edición y el
 * carrito no se conocen entre sí: este archivo es el que los une.
 */
export function Buscador({
  claveDeSesion,
  puedeEditar,
  puedeAnotar,
  proveedores,
}: {
  /** Quién mira: el catálogo guardado en memoria es de esta sesión y de nadie más. */
  claveDeSesion: string
  puedeEditar: boolean
  puedeAnotar: boolean
  proveedores: ProveedorElegible[]
}) {
  const crearMotor = useCallback(() => new MotorMiniSearch(), [])
  const [editando, setEditando] = useState<ArticuloBuscable | null>(null)
  const [seccionEnEdicion, setSeccionEnEdicion] = useState<{
    nombre: string
    cantidad: number
  } | null>(null)
  const [subseccionEnEdicion, setSubseccionEnEdicion] = useState<{
    subcategoria: string | null
    /** El valor guardado: con eso se encuentran los artículos. */
    guardada: string
    /** El que se ve en la lista: es el que se muestra para editar. */
    comoSeVe: string
    cantidad: number
  } | null>(null)
  const [acomodando, setAcomodando] = useState<{
    articulo: ArticuloBuscable
    ubicacion: UbicacionEnLaLista
  } | null>(null)
  const [moviendo, setMoviendo] = useState<{
    categoria: string
    cantidad: number
    categorias: string[]
  } | null>(null)
  const [carritoAbierto, setCarritoAbierto] = useState(false)
  const [cobrando, setCobrando] = useState(false)
  const [anotando, setAnotando] = useState<ArticuloBuscable | null>(null)
  const [cargandoAumento, setCargandoAumento] = useState(false)
  /** Los que llegaron al mínimo con la última venta y se anotaron solos. */
  const [seAnotaron, setSeAnotaron] = useState<string[]>([])
  // Las fórmulas se piden recién al abrir: son novecientos proveedores y
  // esta pantalla se abre de vez en cuando, mientras que la lista se abre
  // todo el día.
  const [formulas, setFormulas] = useState<FormulaListada[] | null>(null)
  const [pidiendoFormulas, setPidiendoFormulas] = useState(false)

  const {
    items,
    clientRequestId,
    totales,
    agregarAlCarrito,
    cambiarEnCarrito,
    sumarEnCarrito,
    quitarDelCarrito,
    marcarDevolucion,
    vaciarCarrito,
  } = useCarrito()

  /**
   * Manda la venta al servidor.
   *
   * Es un `fetch` a un Route Handler y no una Server Action porque esto mismo
   * tiene que poder salir desde la cola offline (Fase 5), donde no hay Server
   * Actions. El `clientRequestId` viene del carrito, generado al abrirlo: si
   * este envío se reintenta, la base reconoce la venta y no la duplica.
   */
  /**
   * Cómo dejar un artículo al día en la lista, sin recargarla.
   *
   * Va en una ref y no en estado porque cambiarlo no tiene que volver a
   * dibujar nada: es una función que la lista deja acá una vez y los
   * modales usan cuando guardan.
   */
  // Acepta un cambio PARCIAL y no un producto entero: la edición manda el
  // artículo completo, pero la venta solo manda el stock que quedó.
  const actualizar = useRef<((cambios: CambiosDelArticulo) => void) | null>(null)
  const guardarElActualizador = useCallback((fn: (cambios: CambiosDelArticulo) => void) => {
    actualizar.current = fn
  }, [])

  const cobrar = useCallback(
    async (
      medio: MedioPago,
      recibido: string | null,
      cobrado: string | null,
    ): Promise<RespuestaVenta> => {
      const respuesta = await fetch('/api/ventas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientRequestId,
          medio,
          recibido,
          cobrado,
          fechaCliente: new Date().toISOString(),
          items: items.map((i) => ({
            codigoInterno: i.codigoInterno,
            nombre: i.nombre,
            medida: i.medida,
            cantidad: i.cantidad,
            precioEfectivo: i.precioEfectivo,
            precioLista: i.precioLista,
            devolucion: i.devolucion ?? null,
          })),
        }),
      })
      const resultado = (await respuesta.json()) as RespuestaVenta

      if (resultado.ok) {
        // El stock baja en la fila, sin volver a pedir el catálogo. Con
        // 7.400 artículos, recargar para descontar dos unidades son varios
        // segundos, y en el mostrador hay alguien esperando el vuelto.
        for (const e of resultado.venta.existencias) {
          actualizar.current?.({ codigoInterno: e.codigoInterno, stock: e.stock })
        }
        const anotados = resultado.venta.existencias.filter((e) => e.anotado)
        if (anotados.length > 0) setSeAnotaron(anotados.map((e) => e.codigoInterno))
      }

      return resultado
    },
    [clientRequestId, items],
  )

  const abrirEdicion = useCallback(
    (articulo: ArticuloBuscable) => {
      if (puedeEditar) setEditando(articulo)
    },
    [puedeEditar],
  )

  const abrirAnotador = useCallback((articulo: ArticuloBuscable) => setAnotando(articulo), [])

  const abrirMovedor = useCallback(
    (categoria: string, cantidad: number, categorias: string[]) =>
      setMoviendo({ categoria, cantidad, categorias }),
    [],
  )

  const abrirAcomodador = useCallback(
    (articulo: ArticuloBuscable, ubicacion: UbicacionEnLaLista) =>
      setAcomodando({ articulo, ubicacion }),
    [],
  )

  const abrirEdicionDeSeccion = useCallback(
    (nombre: string, cantidad: number) => setSeccionEnEdicion({ nombre, cantidad }),
    [],
  )

  const abrirEdicionDeSubseccion = useCallback(
    (subcategoria: string | null, guardada: string, comoSeVe: string, cantidad: number) =>
      setSubseccionEnEdicion({ subcategoria, guardada, comoSeVe, cantidad }),
    [],
  )

  const accesoCarrito = useMemo(
    () => ({
      agregar: (a: ArticuloBuscable) => {
        agregarAlCarrito({
          codigoInterno: a.codigoInterno,
          nombre: a.nombre,
          medida: a.medida,
          precioEfectivo: a.precioEfectivo,
          precioLista: a.precioLista,
        })
        // La primera vez que se agrega algo, el carrito se abre solo: quien
        // recién empieza a usarlo no tiene por qué saber dónde está.
        setCarritoAbierto(true)
      },
    }),
    [agregarAlCarrito],
  )

  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1">
        <PantallaBusqueda
          crearMotor={crearMotor}
          claveDeSesion={claveDeSesion}
          onEditar={abrirEdicion}
          onPuedeActualizar={guardarElActualizador}
          onEditarSeccion={puedeEditar ? abrirEdicionDeSeccion : undefined}
          onMoverSeccion={puedeEditar ? abrirMovedor : undefined}
          onEditarSubseccion={puedeEditar ? abrirEdicionDeSubseccion : undefined}
          onAnotar={puedeAnotar ? abrirAnotador : undefined}
          onOrganizar={puedeEditar ? abrirAcomodador : undefined}
          onCargarAumento={puedeEditar ? () => setCargandoAumento(true) : undefined}
          onVerFormulas={
            puedeEditar
              ? async () => {
                  if (pidiendoFormulas) return
                  setPidiendoFormulas(true)
                  try {
                    setFormulas(await verFormulas())
                  } finally {
                    setPidiendoFormulas(false)
                  }
                }
              : undefined
          }
          carrito={accesoCarrito}
        />
      </div>

      {!carritoAbierto && totales.renglones > 0 && (
        <button
          type="button"
          onClick={() => setCarritoAbierto(true)}
          aria-label={`Abrir el carrito, ${totales.renglones} ítems`}
          className="fixed bottom-5 right-5 z-20 flex items-center gap-2 rounded-full bg-[var(--color-efectivo)] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-opacity duration-150 hover:opacity-90"
        >
          <ShoppingCart size={17} aria-hidden="true" />
          <span className="tabular">{totales.renglones}</span>
        </button>
      )}

      {seAnotaron.length > 0 && (
        <AvisoDeAnotados codigos={seAnotaron} alCerrar={() => setSeAnotaron([])} />
      )}

      <PanelCarrito
        items={items}
        totales={totales}
        abierto={carritoAbierto}
        onCerrar={() => setCarritoAbierto(false)}
        onCambiarCantidad={cambiarEnCarrito}
        onSumarCantidad={sumarEnCarrito}
        onQuitar={quitarDelCarrito}
        onMarcarDevolucion={marcarDevolucion}
        onVaciar={vaciarCarrito}
        onCobrar={() => setCobrando(true)}
      />

      {cobrando && (
        <ModalCobro
          items={items}
          onCerrar={() => setCobrando(false)}
          onCobrar={cobrar}
          onVendida={() => {
            // Venta cerrada: carrito nuevo, con un clientRequestId nuevo.
            vaciarCarrito()
            setCarritoAbierto(false)
          }}
        />
      )}

      {anotando && (
        <ModalAnotarFaltante
          articulo={{
            codigoInterno: anotando.codigoInterno,
            descripcion: anotando.nombre,
            // El catálogo trae el nombre del proveedor principal, no su id:
            // se busca acá contra la lista que ya está en la página, sin ir
            // al servidor.
            proveedorSugerido: proveedores.find((p) => p.nombre === anotando.grupo)?.id ?? null,
          }}
          proveedores={proveedores}
          onCerrar={() => setAnotando(null)}
          onAnotar={anotarParaPedir}
        />
      )}

      {seccionEnEdicion && (
        <ModalRenombrarSeccion
          subcategoria={seccionEnEdicion.nombre}
          cantidad={seccionEnEdicion.cantidad}
          onCerrar={() => setSeccionEnEdicion(null)}
          onRenombrar={async (nueva) => {
            const resultado = await renombrarSeccion({
              anterior: seccionEnEdicion.nombre,
              nueva,
            })
            // Igual que al editar un producto: el catálogo que tiene el
            // navegador quedó viejo. En la Fase 2 esto pasa a ser una
            // actualización incremental por `rev`, sin recargar.
            if (resultado.ok) window.location.reload()
            return resultado
          }}
        />
      )}

      {subseccionEnEdicion && (
        <ModalRenombrarSeccion
          // Se muestra el nombre que SE VE en la lista, no el guardado.
          // Mostraban cosas distintas --la lista recorta lo que la categoría
          // ya dice-- y uno terminaba editando un texto que no era el que
          // tenía delante. Lo que se escriba se guarda tal cual, así que a
          // partir del primer cambio los dos dicen lo mismo.
          subcategoria={subseccionEnEdicion.comoSeVe}
          cantidad={subseccionEnEdicion.cantidad}
          dentroDe={subseccionEnEdicion.subcategoria}
          onCerrar={() => setSubseccionEnEdicion(null)}
          onRenombrar={async (nueva) => {
            const resultado = await renombrarSubseccion({
              subcategoria: subseccionEnEdicion.subcategoria,
              anterior: subseccionEnEdicion.guardada,
              nueva,
            })
            if (resultado.ok) window.location.reload()
            return resultado
          }}
        />
      )}

      {moviendo && (
        <ModalMoverCategoria
          categoria={moviendo.categoria}
          cantidad={moviendo.cantidad}
          categorias={moviendo.categorias}
          onCerrar={() => setMoviendo(null)}
          onMover={async (antesDe) => {
            const resultado = await moverCategoriaDeLugar({
              categoria: moviendo.categoria,
              antesDe,
            })
            if (resultado.ok) window.location.reload()
            return resultado
          }}
        />
      )}

      {acomodando && (
        <ModalOrganizar
          articulo={{
            codigoInterno: acomodando.articulo.codigoInterno,
            nombre: acomodando.articulo.nombre,
            categoria: acomodando.articulo.subcategoria,
            subcategoria: acomodando.articulo.subdivision,
            cuantos: acomodando.ubicacion.cuantos,
          }}
          categorias={acomodando.ubicacion.categorias}
          subcategorias={acomodando.ubicacion.subcategorias}
          onCerrar={() => setAcomodando(null)}
          onOrganizar={async (datos) => {
            const resultado = await acomodarEnLaLista({
              codigoInterno: acomodando.articulo.codigoInterno,
              ...datos,
            })
            // El catálogo que tiene el navegador quedó viejo. En la Fase 2
            // esto pasa a ser una actualización por `rev`, sin recargar.
            if (resultado.ok) window.location.reload()
            return resultado
          }}
        />
      )}

      {formulas !== null && (
        <ModalFormulas
          formulas={formulas}
          puedeEditar={puedeEditar}
          onCerrar={() => setFormulas(null)}
          onGuardar={(proveedorId, descuentoPct, ivaPct) =>
            guardarFormulaDeProveedor({ proveedorId, descuentoPct, ivaPct })
          }
        />
      )}

      {cargandoAumento && (
        <ModalAumento
          proveedores={proveedores}
          onCerrar={() => setCargandoAumento(false)}
          onCalcular={(proveedorId, porcentaje) =>
            calcularAumentoDeProveedor({ proveedorId, porcentaje })
          }
          onAplicar={async (proveedorId, porcentaje) => {
            const resultado = await cargarAumento({ proveedorId, porcentaje })
            // Un aumento toca cientos de filas de la lista que se está
            // mirando: acá sí vale bajar el catálogo de nuevo.
            if (resultado.ok) window.location.reload()
            return resultado
          }}
        />
      )}

      {editando && (
        <ModalEditarProducto
          producto={{ ...editando, costoQueSale: costoQueSale(editando) }}
          puedeVerCostos={editando.costo !== null}
          onCerrar={() => setEditando(null)}
          onGuardar={async (datos) => {
            const resultado = await guardarProducto(datos)
            // La fila se reemplaza en el lugar, sin recargar. Recargar es
            // volver a bajar los 7.400 artículos y rearmar el índice de
            // búsqueda: varios segundos cada vez, y corrigiendo veinte
            // precios seguidos se vuelve inusable.
            if (resultado.ok) {
              const caja = resultado.caja
              actualizar.current?.({
                ...resultado.producto,
                ...(caja && {
                  otrosPrecios: editando.otrosPrecios.map((o) =>
                    o.id === caja.id ? { ...o, ...caja } : o,
                  ),
                }),
              })
              // Los que sacan su costo de este, recalculados con él.
              for (const d of resultado.derivados) actualizar.current?.(d)
            }
            return resultado
          }}
        />
      )}
    </div>
  )
}

/**
 * El aviso de que algo se anotó solo en la lista de pedidos.
 *
 * Aparece abajo a la izquierda, se va solo y no pide que nadie lo cierre:
 * es información, no una pregunta. Interrumpir al vendedor con un cartel
 * que hay que aceptar, justo después de cobrar y con el cliente esperando
 * el vuelto, sería peor que no avisar.
 */
function AvisoDeAnotados({
  codigos,
  alCerrar,
}: {
  codigos: readonly string[]
  alCerrar: () => void
}) {
  useEffect(() => {
    const reloj = setTimeout(alCerrar, SEGUNDOS_DEL_AVISO * 1000)
    return () => clearTimeout(reloj)
  }, [alCerrar, codigos])

  const cuantos = codigos.length

  return (
    <div
      role="status"
      className="fixed bottom-5 left-5 z-30 flex max-w-sm items-start gap-2.5 rounded-lg border border-[var(--color-borde-fuerte)] bg-[var(--color-superficie)] px-3.5 py-3 text-sm shadow-lg"
    >
      <ClipboardCheck
        size={17}
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-[var(--color-alerta)]"
      />
      <div className="min-w-0">
        <p className="font-medium">
          {cuantos === 1
            ? 'Se anotó 1 artículo para pedir'
            : `Se anotaron ${cuantos} artículos para pedir`}
        </p>
        <p className="mt-0.5 text-xs text-[var(--color-texto-suave)]">
          Llegaron a su mínimo. Están en Proveedores, con el código {codigos.slice(0, 3).join(', ')}
          {cuantos > 3 ? ` y ${cuantos - 3} más` : ''}.
        </p>
      </div>
      <button
        type="button"
        onClick={alCerrar}
        aria-label="Cerrar el aviso"
        className="ml-1 shrink-0 cursor-pointer text-[var(--color-texto-suave)] hover:text-[var(--color-texto)]"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  )
}

/** Cuánto queda el aviso en pantalla antes de irse solo. */
const SEGUNDOS_DEL_AVISO = 8

/**
 * De dónde sale el costo de un artículo, explicado para el lápiz.
 *
 * El nombre de la medida cerrada se busca en el catálogo cargado: el
 * catálogo solo trae su código, y "sale de 551" no le dice nada a nadie.
 */
function costoQueSale(articulo: ArticuloBuscable): CostoQueSaleDeOtro | null {
  const explicacion = explicarDeDondeSaleElCosto(articulo, (codigo) => {
    const origen = articuloDelCatalogo(codigo)
    return origen ? nombreCompleto(origen.nombre, origen.medida, origen.marca) : undefined
  })
  if (explicacion === null) return null
  const caja = articulo.otrosPrecios.find((o) => o.id === articulo.costoSaleDe?.cantidadId)
  return {
    explicacion,
    caja: caja ? { cantidad: caja.cantidad, costo: caja.costo } : null,
  }
}

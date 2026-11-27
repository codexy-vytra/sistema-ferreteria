'use client'

import { useMemo, useState, useTransition } from 'react'
import {
  Check,
  ClipboardCheck,
  ClipboardList,
  Copy,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react'
import { formatearCantidad } from '@/shared/ui/formato'
import { fechaCorta } from '@/shared/ui/fecha'
import {
  armarTextoDelPedido,
  estadosPosiblesDesde,
  etiquetaDeEstado,
  type EstadoFaltante,
  type GrupoDeProveedor,
  type ProveedorElegible,
  type ResultadoFaltante,
} from '@/modules/faltantes/contratos'
import { ModalAnotarFaltante } from './ModalAnotarFaltante'

/**
 * Lo que hay que comprarle a cada proveedor.
 *
 * Reemplaza la hoja "FALTANTES" de la planilla y está armada para el momento
 * en que se usa: con el proveedor del otro lado del teléfono, leyéndole la
 * lista. Por eso está agrupada por proveedor y no por fecha ni por rubro, y
 * por eso los proveedores con cosas por pedir aparecen arriba.
 *
 * Cada renglón se marca con un clic. No hay confirmación en el medio: marcar
 * algo de más se deshace con el botón de al lado, y una ventana de "¿estás
 * seguro?" por cada artículo de una lista de treinta sería insoportable.
 */
export function PantallaProveedores({
  grupos,
  proveedores,
  puedeGestionar,
  acciones,
}: {
  grupos: GrupoDeProveedor[]
  proveedores: ProveedorElegible[]
  /** Marcar como pedido o recibido y borrar es de quien compra, no del vendedor. */
  puedeGestionar: boolean
  /**
   * Abre el modal para cargar un aumento. Sin esto, el botón no aparece.
   *
   * Vive en el módulo de precios y esta pantalla es la de faltantes, así
   * que no se importa: el botón está acá porque es acá donde uno piensa en
   * un proveedor, pero quién sabe cargar un aumento es otro.
   */
  acciones: {
    anotar: (datos: {
      codigoInterno: string | null
      descripcion: string
      proveedorId: string | null
      cantidad: number
      notas: string | null
    }) => Promise<ResultadoFaltante>
    cambiarEstado: (id: string, estado: EstadoFaltante) => Promise<ResultadoFaltante>
    borrar: (id: string) => Promise<ResultadoFaltante>
  }
}) {
  const [anotando, setAnotando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, empezar] = useTransition()

  const totalPorPedir = useMemo(
    () => grupos.reduce((suma, g) => suma + g.porPedir, 0),
    [grupos],
  )

  function ejecutar(accion: () => Promise<ResultadoFaltante>) {
    empezar(async () => {
      setError(null)
      const r = await accion()
      if (!r.ok) setError(r.error)
    })
  }

  return (
    <div className="flex h-full flex-col">
      {/* El nombre de la sección ya está en la barra de arriba: acá va lo que
          esa barra no puede saber, que es cuánto hay por pedir. */}
      <header className="flex h-[var(--alto-encabezado)] shrink-0 items-center gap-3 border-b border-[var(--color-borde)] px-5">
        <p className="tabular text-sm text-[var(--color-texto-suave)]">
          {totalPorPedir === 0
            ? 'nada por pedir'
            : `${totalPorPedir} ${totalPorPedir === 1 ? 'artículo' : 'artículos'} por pedir`}
        </p>
        <button
          type="button"
          onClick={() => setAnotando(true)}
          className="ml-auto flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[var(--color-acento)] px-3 text-sm font-medium text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90"
        >
          <Plus size={16} aria-hidden="true" />
          Anotar algo
        </button>
      </header>

      {error && (
        <p
          role="alert"
          className="mx-5 mt-4 rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
        >
          {error}
        </p>
      )}

      {grupos.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <ClipboardList size={38} aria-hidden="true" className="text-[var(--color-borde-fuerte)]" />
          <p className="max-w-sm text-sm text-[var(--color-texto-suave)]">
            No hay nada anotado. Cuando algo se acabe, tocá el anotador al final de su fila en la
            lista de precios y aparece acá, abajo de su proveedor.
          </p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <ul className="flex flex-col gap-5">
            {grupos.map((g) => (
              <li
                key={g.proveedorId ?? 'sin'}
                className="overflow-hidden rounded-xl border border-[var(--color-borde)]"
              >
                <div className="flex items-center gap-2 border-b border-[var(--color-borde)] bg-[var(--color-superficie-2)] px-4 py-2.5">
                  <h2 className="truncate text-sm font-semibold">{g.proveedor}</h2>
                  {g.porPedir > 0 && (
                    <span className="tabular shrink-0 rounded-full bg-[var(--color-acento)]/15 px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--color-acento)]">
                      {g.porPedir} por pedir
                    </span>
                  )}
                  <BotonCopiarPedido grupo={g} />
                </div>

                <ul>
                  {g.renglones.map((r) => (
                    <li
                      key={r.id}
                      className={`flex items-center gap-5 border-b border-[var(--color-borde)]/60 px-4 py-2.5 last:border-b-0 ${
                        r.estado === 'PENDIENTE' ? '' : 'opacity-60'
                      }`}
                    >
                      {/* La cantidad es lo que se canta por teléfono, así que
                          es lo más grande del renglón y lo único con color.
                          Separada del nombre para que no se lean como una
                          sola cosa. */}
                      <span className="tabular w-12 shrink-0 text-right text-xl font-bold text-[var(--color-acento)]">
                        {formatearCantidad(Number(r.cantidad))}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm ${
                            r.estado === 'RECIBIDO' || r.estado === 'CANCELADO' ? 'line-through' : ''
                          }`}
                          title={r.descripcion}
                        >
                          {r.descripcion}
                        </span>
                        <span className="tabular block truncate text-xs text-[var(--color-texto-suave)]">
                          {r.codigoInterno && `${r.codigoInterno} · `}
                          {fechaCorta(r.creadoEn)}
                          {r.anotadoPor && ` · ${r.anotadoPor}`}
                          {r.notas && ` · ${r.notas}`}
                        </span>
                      </span>

                      {r.estado !== 'PENDIENTE' && (
                        <span className="shrink-0 rounded-full border border-[var(--color-borde)] px-2 py-0.5 text-[0.6875rem] text-[var(--color-texto-suave)]">
                          {etiquetaDeEstado(r.estado)}
                        </span>
                      )}

                      {puedeGestionar && (
                        <AccionesDeRenglon
                          estado={r.estado}
                          onCambiar={(estado) => ejecutar(() => acciones.cambiarEstado(r.id, estado))}
                          onBorrar={() => ejecutar(() => acciones.borrar(r.id))}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {anotando && (
        <ModalAnotarFaltante
          articulo={{ codigoInterno: null, descripcion: '', proveedorSugerido: null }}
          proveedores={proveedores}
          onCerrar={() => setAnotando(false)}
          onAnotar={acciones.anotar}
        />
      )}
    </div>
  )
}

/**
 * Copia un texto al portapapeles, por las buenas o por las de antes.
 *
 * `navigator.clipboard` es lo correcto, pero se niega más seguido de lo que
 * uno espera: pide contexto seguro y que el documento tenga el foco, y la
 * ventana del mostrador puede perderlo con un clic en otro lado. Cuando se
 * niega queda el camino viejo —un textarea invisible y `execCommand`—, que
 * está deprecado pero anda en todos lados y no pide permiso.
 *
 * Copiar el pedido es el último paso de un trabajo manual: que falle por una
 * cuestión de foco sería hacerle reescribir treinta renglones a mano.
 */
async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // Sigue el camino de abajo.
  }

  try {
    const campo = document.createElement('textarea')
    campo.value = texto
    // Fuera de la vista pero enfocable: un `display: none` no se puede
    // seleccionar y la copia no tendría nada que copiar.
    campo.setAttribute('readonly', '')
    campo.style.position = 'fixed'
    campo.style.top = '-1000px'
    campo.style.opacity = '0'
    document.body.appendChild(campo)
    campo.select()
    const listo = document.execCommand('copy')
    document.body.removeChild(campo)
    return listo
  } catch {
    return false
  }
}

/**
 * Copia el pedido de un proveedor al portapapeles.
 *
 * Es para pegárselo directamente al proveedor por donde se le pida. Copia
 * solo lo que está **por pedir**: lo que ya se pidió está en la lista como
 * historia y mandarlo de nuevo sería pedir dos veces.
 *
 * El botón confirma copiando en sí mismo durante unos segundos. Sin esa
 * señal no hay forma de saber si funcionó: el portapapeles no se ve.
 */
function BotonCopiarPedido({ grupo }: { grupo: GrupoDeProveedor }) {
  const [copiado, setCopiado] = useState(false)
  const [falló, setFalló] = useState(false)

  const porPedir = grupo.renglones.filter((r) => r.estado === 'PENDIENTE')

  async function copiar() {
    const texto = armarTextoDelPedido(porPedir)
    const listo = await copiarAlPortapapeles(texto)
    if (listo) {
      setCopiado(true)
      setFalló(false)
      setTimeout(() => setCopiado(false), 2500)
    } else {
      // Decirlo es mejor que dejar al vendedor pegando un portapapeles vacío.
      setFalló(true)
      setTimeout(() => setFalló(false), 4000)
    }
  }

  if (porPedir.length === 0) return null

  return (
    <button
      type="button"
      onClick={() => void copiar()}
      title={`Copiar el pedido de ${grupo.proveedor} para pasárselo al proveedor`}
      aria-label={`Copiar el pedido de ${grupo.proveedor}, ${porPedir.length} artículos`}
      className={`ml-auto flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs transition-colors duration-150 ${
        copiado
          ? 'border-[var(--color-efectivo)] text-[var(--color-efectivo)]'
          : 'border-[var(--color-borde)] text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie)] hover:text-[var(--color-texto)]'
      }`}
    >
      {copiado ? (
        <ClipboardCheck size={14} aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
      {copiado ? 'Copiado' : falló ? 'No se pudo' : 'Copiar pedido'}
    </button>
  )
}

/**
 * Los botones de un renglón.
 *
 * Se muestran solo los estados a los que de verdad se puede pasar, en vez de
 * mostrarlos todos y rechazar la mitad: un botón que existe y no funciona es
 * peor que uno que no está.
 */
function AccionesDeRenglon({
  estado,
  onCambiar,
  onBorrar,
}: {
  estado: EstadoFaltante
  onCambiar: (estado: EstadoFaltante) => void
  onBorrar: () => void
}) {
  const posibles = estadosPosiblesDesde(estado)

  const ICONOS: Partial<Record<EstadoFaltante, typeof Check>> = {
    PEDIDO: ClipboardList,
    RECIBIDO: Check,
    PENDIENTE: Undo2,
    CANCELADO: RotateCcw,
  }

  const TITULOS: Record<EstadoFaltante, string> = {
    PEDIDO: 'Marcar como pedido',
    RECIBIDO: 'Marcar como recibido',
    PENDIENTE: 'Volver a por pedir',
    CANCELADO: 'Cancelar: no se pide más',
  }

  return (
    <span className="flex shrink-0 items-center gap-1">
      {posibles.map((destino) => {
        const Icono = ICONOS[destino] ?? Check
        return (
          <button
            key={destino}
            type="button"
            onClick={() => onCambiar(destino)}
            title={TITULOS[destino]}
            aria-label={TITULOS[destino]}
            className={`grid size-8 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] ${
              destino === 'RECIBIDO' ? 'hover:text-[var(--color-efectivo)]' : 'hover:text-[var(--color-texto)]'
            }`}
          >
            <Icono size={15} aria-hidden="true" />
          </button>
        )
      })}

      <button
        type="button"
        onClick={onBorrar}
        title="Borrar de la lista"
        aria-label="Borrar de la lista"
        className="grid size-8 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] transition-colors duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-error)]"
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>
    </span>
  )
}

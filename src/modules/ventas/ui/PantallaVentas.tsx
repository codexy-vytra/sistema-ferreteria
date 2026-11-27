'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ChevronDown, ChevronRight, Pencil, Receipt, X } from 'lucide-react'
import { formatearPesos } from '@/shared/ui/formato'
import { diaDe, fechaLarga, horaCorta } from '@/shared/ui/fecha'
import { etiquetaDeMotivo } from '../domain/carrito'
import { MEDIOS_PAGO, etiquetaDeMedio, type MedioPago } from '../domain/medios-pago'
import { PERIODOS, etiquetaDePeriodo, type Periodo } from '../domain/periodo'
import {
  agruparPorDia,
  resumirVentas,
  type RenglonDeVenta,
  type VentaDelRegistro,
} from '../domain/registro'

/**
 * El registro de ventas.
 *
 * Reemplaza al cuaderno, así que se parece a un cuaderno: las ventas en orden,
 * de la más nueva a la más vieja, con un corte visible cada vez que cambia el
 * día. Lo que se pregunta a diario —"cuánto se hizo hoy", "cuánto entró en
 * efectivo"— está arriba de todo y no hay que calcularlo.
 *
 * El medio de pago se puede corregir. No es un lujo: en el mostrador pasa
 * todos los días que el cliente dice que paga con Mercado Pago, la tarjeta no
 * anda y termina pagando en efectivo. Sin poder corregirlo, el cierre de caja
 * no cierra y la diferencia aparece a la noche, cuando ya nadie se acuerda de
 * cuál fue.
 */

/** "hoy", "ayer", o la fecha escrita. Un título que se lee sin pensar. */
function tituloDelDia(dia: string, hoy: string, ayer: string): string {
  if (dia === hoy) return 'Hoy'
  if (dia === ayer) return 'Ayer'
  return fechaLarga(`${dia}T12:00:00.000Z`)
}

function Caja({
  titulo,
  valor,
  acento,
}: {
  titulo: string
  valor: string
  acento?: string
}) {
  return (
    <div className="min-w-0 rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] px-4 py-3">
      <p className="truncate text-xs text-[var(--color-texto-suave)]">{titulo}</p>
      <p
        className="tabular mt-1 truncate text-xl font-bold"
        style={acento ? { color: acento } : undefined}
      >
        {valor}
      </p>
    </div>
  )
}

export function PantallaVentas({
  ventas,
  periodo,
  hoy,
  ayer,
  puedeEditar,
  onCambiarMedio,
  onVerRenglones,
}: {
  ventas: VentaDelRegistro[]
  /** Desde cuándo se está mirando. El corte lo hizo el servidor. */
  periodo: Periodo
  /** El día de hoy en la zona de la ferretería, calculado en el servidor. */
  hoy: string
  ayer: string
  puedeEditar: boolean
  onCambiarMedio: (ventaId: string, medio: MedioPago) => Promise<{ ok: boolean; error?: string }>
  onVerRenglones: (
    ventaId: string,
  ) => Promise<{ ok: true; renglones: RenglonDeVenta[] } | { ok: false; error: string }>
}) {
  const router = useRouter()
  const parametros = useSearchParams()

  // La pantalla del mostrador queda abierta toda la noche. Si "hoy" se
  // calculara una sola vez, a la mañana siguiente el registro seguiría
  // mostrando el día anterior y el total de la jornada arrancaría mal.
  useEffect(() => {
    const revisar = () => {
      if (diaDe(new Date()) !== hoy) router.refresh()
    }
    const cada = setInterval(revisar, 60_000)
    document.addEventListener('visibilitychange', revisar)
    return () => {
      clearInterval(cada)
      document.removeEventListener('visibilitychange', revisar)
    }
  }, [hoy, router])

  function verPeriodo(cual: Periodo) {
    const siguientes = new URLSearchParams(parametros.toString())
    siguientes.set('periodo', cual.toLowerCase())
    // Por la dirección y no por estado: el período decide QUÉ se trae de la
    // base, así que lo tiene que resolver el servidor. De paso, la pantalla
    // queda compartible y el botón de atrás funciona.
    router.push(`/ventas?${siguientes.toString()}`)
  }

  const [filtros, setFiltros] = useState<Set<MedioPago>>(new Set())
  const [editando, setEditando] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Lo que ya se corrigió en esta pantalla, para no recargar toda la página
  // por cambiar un medio de pago.
  const [corregidos, setCorregidos] = useState<Record<string, MedioPago>>({})
  const [abierta, setAbierta] = useState<string | null>(null)
  // Los renglones se piden una vez y quedan: volver a abrir la misma venta
  // no tiene por qué ir de nuevo al servidor.
  const [renglones, setRenglones] = useState<Record<string, RenglonDeVenta[]>>({})

  const conCorrecciones = useMemo(
    () => ventas.map((v) => (corregidos[v.id] ? { ...v, medio: corregidos[v.id]! } : v)),
    [ventas, corregidos],
  )

  const visibles = useMemo(
    () => (filtros.size === 0 ? conCorrecciones : conCorrecciones.filter((v) => filtros.has(v.medio))),
    [conCorrecciones, filtros],
  )

  // Las cuentas de arriba son de lo que se está mirando. Con el filtro de
  // efectivo puesto, la caja de efectivo y el total dicen lo mismo, y eso
  // es correcto: es lo que hay en pantalla.
  const resumen = useMemo(() => resumirVentas(visibles), [visibles])
  const dias = useMemo(() => agruparPorDia(visibles), [visibles])

  function alternar(medio: MedioPago) {
    setFiltros((previos) => {
      const siguiente = new Set(previos)
      if (siguiente.has(medio)) siguiente.delete(medio)
      else siguiente.add(medio)
      return siguiente
    })
  }

  async function abrir(ventaId: string) {
    if (abierta === ventaId) {
      setAbierta(null)
      return
    }
    setAbierta(ventaId)
    if (renglones[ventaId]) return

    const resultado = await onVerRenglones(ventaId)
    if (resultado.ok) {
      setRenglones((previos) => ({ ...previos, [ventaId]: resultado.renglones }))
    } else {
      setError(resultado.error)
    }
  }

  async function corregir(ventaId: string, medio: MedioPago) {
    setGuardando(true)
    setError(null)
    try {
      const resultado = await onCambiarMedio(ventaId, medio)
      if (resultado.ok) {
        setCorregidos((previos) => ({ ...previos, [ventaId]: medio }))
        setEditando(null)
      } else {
        setError(resultado.error ?? 'No se pudo guardar')
      }
    } catch {
      setError('No se pudo guardar. Revisá la conexión e intentá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto p-5">
      {/* ── Desde cuándo ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {PERIODOS.map((cual) => (
          <button
            key={cual}
            type="button"
            onClick={() => verPeriodo(cual)}
            aria-pressed={periodo === cual}
            className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ${
              periodo === cual
                ? 'border-[var(--color-acento)] bg-[var(--color-acento)] text-[var(--color-sobre-acento)]'
                : 'border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
            }`}
          >
            {etiquetaDePeriodo(cual)}
          </button>
        ))}
      </div>

      {/* ── Las cuatro cuentas ── */}
      <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <Caja titulo="Facturación total" valor={formatearPesos(resumen.total)} />
        <Caja
          titulo="En efectivo"
          valor={formatearPesos(resumen.efectivo)}
          acento="var(--color-efectivo)"
        />
        <Caja
          titulo="Mercado Pago y tarjetas"
          valor={formatearPesos(resumen.electronico)}
          acento="var(--color-lista)"
        />
        <Caja titulo="Ventas" valor={String(resumen.cantidad)} />
      </div>

      {/* ── Los filtros ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltros(new Set())}
          className={`h-8 cursor-pointer rounded-full border px-3 text-xs transition-colors duration-150 ${
            filtros.size === 0
              ? 'border-[var(--color-acento)] bg-[var(--color-acento)] text-[var(--color-sobre-acento)]'
              : 'border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
          }`}
        >
          Todos
        </button>
        {MEDIOS_PAGO.map((medio) => (
          <button
            key={medio}
            type="button"
            onClick={() => alternar(medio)}
            aria-pressed={filtros.has(medio)}
            className={`h-8 cursor-pointer rounded-full border px-3 text-xs transition-colors duration-150 ${
              filtros.has(medio)
                ? 'border-[var(--color-acento)] bg-[var(--color-acento)] text-[var(--color-sobre-acento)]'
                : 'border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
            }`}
          >
            {etiquetaDeMedio(medio)}
          </button>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="shrink-0 rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
        >
          {error}
        </p>
      )}

      {/* ── El registro ── */}
      {dias.length === 0 ? (
        <div className="grid flex-1 place-items-center text-center">
          <div>
            <Receipt
              size={30}
              aria-hidden="true"
              className="mx-auto text-[var(--color-texto-suave)]"
            />
            <p className="mt-2 text-sm text-[var(--color-texto-suave)]">
              {ventas.length === 0
                ? periodo === 'TODO'
                  ? 'Todavía no hay ventas registradas.'
                  : `No hay ventas en “${etiquetaDePeriodo(periodo).toLowerCase()}”.`
                : 'Ninguna venta con ese medio de pago.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {dias.map((d) => (
            <section key={d.dia}>
              {/* El corte del día. Pegado arriba al hacer scroll: con cien
                  ventas, saber de qué día es la que se está mirando no
                  debería costar subir hasta el título. */}
              <div className="sticky top-0 z-10 flex items-baseline justify-between gap-3 border-b border-[var(--color-borde-fuerte)] bg-[var(--color-fondo)] py-2">
                <h2 className="text-sm font-bold uppercase tracking-wide">
                  {tituloDelDia(d.dia, hoy, ayer)}
                </h2>
                <p className="tabular shrink-0 text-xs text-[var(--color-texto-suave)]">
                  {d.cantidad} {d.cantidad === 1 ? 'venta' : 'ventas'} ·{' '}
                  <span className="font-semibold text-[var(--color-texto)]">
                    {formatearPesos(d.total)}
                  </span>
                </p>
              </div>

              <ul>
                {d.ventas.map((v) => (
                  <li
                    key={v.id}
                    className={`border-b border-[var(--color-borde)]/40 ${
                      v.anulada ? 'opacity-50' : ''
                    }`}
                  >
                  <div className="flex items-center gap-3 py-2">
                    {/* Toda la parte de la izquierda abre el detalle. El medio
                        de pago y el total quedan afuera del botón: ahí hay un
                        lápiz y no se puede anidar un botón adentro de otro. */}
                    <button
                      type="button"
                      onClick={() => void abrir(v.id)}
                      aria-expanded={abierta === v.id}
                      aria-label={`Ver el detalle de la venta ${v.numero}`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded text-left hover:text-[var(--color-texto)]"
                    >
                    {abierta === v.id ? (
                      <ChevronDown size={13} aria-hidden="true" className="shrink-0 text-[var(--color-texto-suave)]" />
                    ) : (
                      <ChevronRight size={13} aria-hidden="true" className="shrink-0 text-[var(--color-texto-suave)]" />
                    )}
                    <span className="tabular w-11 shrink-0 text-xs text-[var(--color-texto-suave)]">
                      {horaCorta(v.fecha)}
                    </span>
                    <span className="tabular w-14 shrink-0 text-xs text-[var(--color-texto-suave)]">
                      #{v.numero}
                    </span>

                    <span className="min-w-0 flex-1 truncate text-xs text-[var(--color-texto-suave)]">
                      {v.renglones} {v.renglones === 1 ? 'artículo' : 'artículos'} · {v.vendedor}
                      {v.anulada && (
                        <span className="ml-2 font-medium text-[var(--color-error)]">anulada</span>
                      )}
                    </span>
                    </button>

                    {editando === v.id ? (
                      <span className="flex items-center gap-1">
                        <select
                          autoFocus
                          defaultValue={v.medio}
                          disabled={guardando}
                          aria-label={`Medio de pago de la venta ${v.numero}`}
                          onChange={(e) => void corregir(v.id, e.target.value as MedioPago)}
                          className="h-7 rounded-md border border-[var(--color-acento)] bg-[var(--color-fondo)] px-2 text-xs outline-none"
                        >
                          {MEDIOS_PAGO.map((m) => (
                            <option key={m} value={m}>
                              {etiquetaDeMedio(m)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setEditando(null)}
                          aria-label="Cancelar"
                          className="grid size-6 cursor-pointer place-items-center rounded text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </span>
                    ) : (
                      <span className="group/medio flex shrink-0 items-center gap-1">
                        <span className="rounded-full bg-[var(--color-superficie-2)] px-2 py-0.5 text-[0.6875rem]">
                          {etiquetaDeMedio(v.medio)}
                        </span>
                        {puedeEditar && !v.anulada && (
                          <button
                            type="button"
                            onClick={() => setEditando(v.id)}
                            title="Corregir el medio de pago"
                            aria-label={`Corregir el medio de pago de la venta ${v.numero}`}
                            className="grid size-6 cursor-pointer place-items-center rounded text-[var(--color-texto-suave)] opacity-0 transition-opacity duration-150 hover:bg-[var(--color-superficie-2)] hover:text-[var(--color-texto)] focus-visible:opacity-100 group-hover/medio:opacity-100"
                          >
                            <Pencil size={11} aria-hidden="true" />
                          </button>
                        )}
                        {corregidos[v.id] && (
                          <Check
                            size={12}
                            aria-label="Corregido"
                            className="text-[var(--color-exito)]"
                          />
                        )}
                      </span>
                    )}

                    {/* En rojo lo que fue plata que salió: una devolución. */}
                    <span
                      className={`tabular w-28 shrink-0 text-right text-sm font-bold ${
                        Number(v.total) < 0
                          ? 'text-[var(--color-error)]'
                          : 'text-[var(--color-efectivo)]'
                      }`}
                    >
                      {formatearPesos(v.total)}
                    </span>
                  </div>

                  {abierta === v.id && (
                    <div className="mb-2 ml-7 rounded-lg border border-[var(--color-borde)] bg-[var(--color-superficie)] px-3 py-2">
                      {renglones[v.id] === undefined ? (
                        <p className="text-xs text-[var(--color-texto-suave)]">Buscando…</p>
                      ) : (
                        <table className="w-full text-xs">
                          <tbody>
                            {renglones[v.id]!.map((l, i) => (
                              <tr
                                key={`${l.codigoInterno}-${i}`}
                                className={l.motivoDevolucion ? 'text-[var(--color-error)]' : ''}
                              >
                                <td className="tabular w-14 py-0.5 align-top text-[var(--color-texto-suave)]">
                                  {l.codigoInterno}
                                </td>
                                <td className="py-0.5 pr-3 align-top">
                                  {l.nombre}
                                  {l.motivoDevolucion && (
                                    <span className="block text-[0.6875rem]">
                                      Devolución · {etiquetaDeMotivo(l.motivoDevolucion)}
                                      {l.detalleDevolucion && ` · «${l.detalleDevolucion}»`}
                                    </span>
                                  )}
                                </td>
                                {/* El precio es EL QUE SE COBRÓ: el de contado
                                    si pagó en efectivo, el de lista si pagó
                                    con tarjeta. Mostrar los dos acá invitaría
                                    a la pregunta que el detalle viene a
                                    contestar. */}
                                <td className="tabular w-32 py-0.5 text-right align-top text-[var(--color-texto-suave)]">
                                  {Number(l.cantidad)} × {formatearPesos(l.precioUnitario)}
                                </td>
                                <td className="tabular w-24 py-0.5 text-right align-top font-medium">
                                  {formatearPesos(l.subtotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

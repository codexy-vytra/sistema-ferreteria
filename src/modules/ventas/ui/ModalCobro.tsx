'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, TriangleAlert, Undo2, X } from 'lucide-react'
import { Dinero } from '@/shared/dominio/dinero'
import { formatearPesos } from '@/shared/ui/formato'
import {
  armarCobro,
  calcularVuelto,
  motivoParaNoCobrar,
  redondeoDelCobro,
  totalACobrar,
} from '../domain/cobro'
import { MEDIOS_PAGO, etiquetaDeMedio, pideVuelto, requiereCliente } from '../domain/medios-pago'
import type { ItemCarrito } from '../domain/carrito'
import type { MedioPago } from '../domain/medios-pago'
import type { RespuestaVenta, VentaRegistrada } from '../contratos'

/**
 * El cobro de la venta.
 *
 * Se arma alrededor de una sola pregunta: cómo paga. El total cambia con la
 * respuesta —efectivo y transferencia van al precio de contado, las tarjetas al
 * de lista— y se muestra grande, porque es el número que el vendedor le canta
 * al cliente.
 *
 * Los medios se eligen con las teclas 1 a 5 y se confirma con Enter. En el
 * mostrador, con el cliente enfrente, soltar el teclado para buscar el mouse es
 * tiempo perdido.
 *
 * **Cuando el total da negativo, es plata que sale.** El carrito tiene una
 * devolución que pesa más que lo que se lleva. Todo se pinta de rojo, el
 * total dice cuánto se le devuelve, y antes de registrar aparece un cartel
 * que pide confirmar: un Enter de más no puede sacar plata de la caja.
 */
export function ModalCobro({
  items,
  onCerrar,
  onCobrar,
  onVendida,
}: {
  items: readonly ItemCarrito[]
  onCerrar: () => void
  onCobrar: (
    medio: MedioPago,
    recibido: string | null,
    cobrado: string | null,
  ) => Promise<RespuestaVenta>
  /** Se llama al cerrar una venta confirmada, para vaciar el carrito. */
  onVendida: () => void
}) {
  const [medio, setMedio] = useState<MedioPago>('EFECTIVO')
  const [recibidoTexto, setRecibidoTexto] = useState('')
  const [cobradoTexto, setCobradoTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [cobrando, setCobrando] = useState(false)
  const [vendida, setVendida] = useState<VentaRegistrada | null>(null)
  /** El cartel de "¿seguro?" de una devolución está a la vista. */
  const [confirmando, setConfirmando] = useState(false)

  const botonCobrar = useRef<HTMLButtonElement>(null)
  const botonListo = useRef<HTMLButtonElement>(null)
  const botonSeguro = useRef<HTMLButtonElement>(null)

  const calculado = useMemo(() => armarCobro(items, medio).total, [items, medio])

  const hayDevolucion = items.some((i) => i.devolucion)
  // Plata que sale de la caja.
  const devuelve = calculado.esNegativo()
  // Lo que se cobra no tiene redondeo ni "con cuánto paga" si no se cobra.
  const cobraAlgo = calculado.esPositivo()

  const recibido = useMemo(
    () => (cobraAlgo ? leerImporte(recibidoTexto) : null),
    [cobraAlgo, recibidoTexto],
  )
  const cobrado = useMemo(
    () => (cobraAlgo ? leerImporte(cobradoTexto) : null),
    [cobraAlgo, cobradoTexto],
  )

  // Lo que entra a la caja. Vacío el campo, es lo calculado.
  const total = totalACobrar(calculado, cobrado)
  const redondeo = redondeoDelCobro(calculado, cobrado)

  // Se redondea para los dos lados: 17.190 se cobra 18.000 porque no hay
  // cambio, y 92.036,10 se cobra 92.000 porque los seis pesos no los quiere
  // nadie.
  const hayRedondeo = !redondeo.esCero()

  const vuelto = recibido === null ? null : calcularVuelto(total, recibido)
  const impedimento = motivoParaNoCobrar({ items, medio, recibido, cobrado })

  /**
   * El foco arranca en "Cobrar", no en el campo del importe.
   *
   * Es deliberado: mientras el foco está en un campo de texto, los números son
   * el importe y no pueden elegir el medio de pago. Dejándolo en el botón, la
   * venta más común —efectivo, el cliente paga justo— se cierra con un Enter,
   * y las teclas 1 a 6 cambian el medio sin tocar el mouse. El importe
   * recibido, que es el caso menos frecuente, pide un clic o un Tab.
   *
   * Al terminar, el foco pasa a "Listo": otro Enter cierra y el mostrador
   * queda listo para la venta siguiente.
   */
  useEffect(() => {
    if (vendida) botonListo.current?.focus()
    else if (confirmando) botonSeguro.current?.focus()
    else botonCobrar.current?.focus()
  }, [vendida, confirmando])

  function elegirMedio(m: MedioPago) {
    setMedio(m)
    // Con otro medio cambia lo que se devuelve: el "¿seguro?" era por otro número.
    setConfirmando(false)
  }

  function cerrar() {
    if (vendida) onVendida()
    onCerrar()
  }

  async function confirmar() {
    if (impedimento || cobrando) return
    // Una devolución se confirma dos veces: la primera muestra el cartel.
    if (devuelve && !confirmando) {
      setConfirmando(true)
      return
    }
    setError(null)
    setCobrando(true)
    try {
      const respuesta = await onCobrar(
        medio,
        recibido === null ? null : recibido.aString(),
        cobrado === null ? null : cobrado.aString(),
      )
      if (respuesta.ok) setVendida(respuesta.venta)
      else setError(respuesta.error)
    } catch {
      setError('No se pudo conectar con el servidor. Revisá la red e intentá de nuevo.')
    } finally {
      setCobrando(false)
    }
  }

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        cerrar()
        return
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        if (vendida) cerrar()
        else void confirmar()
        return
      }

      // Los números eligen el medio de pago, salvo mientras se tipea el importe
      // recibido: ahí los dígitos son el importe.
      if (vendida || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof HTMLInputElement) return

      const indice = Number(e.key) - 1
      const elegido = MEDIOS_PAGO[indice]
      if (elegido && !requiereCliente(elegido)) {
        e.preventDefault()
        elegirMedio(elegido)
      }
    }

    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
    // A propósito sin lista de dependencias: el manejador lee el medio, el
    // importe recibido y si la venta ya se cerró. Con una lista habría que
    // acordarse de actualizarla cada vez que se agregue un estado, y olvidarse
    // significa que Enter cobre con datos viejos.
  })

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) cerrar()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-cobro"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div>
            <h2 id="titulo-cobro" className="text-base font-semibold">
              {vendida
                ? Dinero.desde(vendida.total).esNegativo()
                  ? `Devolución registrada (venta ${vendida.numero})`
                  : `Venta ${vendida.numero} registrada`
                : devuelve
                  ? 'Devolver plata'
                  : hayDevolucion
                    ? 'Cambio'
                    : 'Cobrar'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-texto-suave)]">
              {items.length} {items.length === 1 ? 'artículo' : 'artículos'}
            </p>
          </div>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {vendida ? (
          <Comprobante venta={vendida} onCerrar={cerrar} botonRef={botonListo} />
        ) : (
          <div className="flex flex-col gap-4 px-5 py-4">
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-[var(--color-texto-suave)]">
                {devuelve ? 'Cómo se le devuelve' : 'Cómo paga'}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {MEDIOS_PAGO.map((m, i) => (
                  <BotonMedio
                    key={m}
                    medio={m}
                    atajo={i + 1}
                    elegido={m === medio}
                    onElegir={() => elegirMedio(m)}
                  />
                ))}
              </div>
            </fieldset>

            {devuelve ? (
              <div className="flex flex-col gap-1 rounded-lg border-2 border-[var(--color-error)] bg-[var(--color-error)]/10 px-4 py-3">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-error)]">
                  <Undo2 size={15} aria-hidden="true" />
                  Es una devolución: se le devuelve plata
                </span>
                <span className="tabular text-right text-3xl font-bold text-[var(--color-error)]">
                  {formatearPesos(calculado.valorAbsoluto().aString())}
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-2 rounded-lg bg-[var(--color-superficie-2)] px-4 py-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-[var(--color-texto-suave)]">
                    {hayRedondeo ? 'Suma de la lista' : 'Total a cobrar'}
                  </span>
                  <span
                    className={
                      hayRedondeo
                        ? 'tabular text-lg text-[var(--color-texto-suave)]'
                        : 'tabular text-3xl font-bold text-[var(--color-efectivo)]'
                    }
                  >
                    {formatearPesos(calculado.aString())}
                  </span>
                </div>

                {hayRedondeo && (
                  <div className="flex items-baseline justify-between border-t border-[var(--color-borde)] pt-2">
                    <span className="text-sm text-[var(--color-texto-suave)]">
                      Se cobra
                      <span className="ml-2 text-xs">
                        ({redondeo.esNegativo() ? '' : '+'}
                        {formatearPesos(redondeo.aString())} de redondeo)
                      </span>
                    </span>
                    <span className="tabular text-3xl font-bold text-[var(--color-efectivo)]">
                      {formatearPesos(total.aString())}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Lo que de verdad se cobra.
                En el mostrador el número calculado casi nunca es el que entra
                a la caja: "17.190" se cobra 18.000 porque no hay cambio. Si
                eso se arregla de memoria al cerrar la caja, la caja nunca da.
                Vacío es cobrar justo lo calculado, que es lo de siempre, así
                que el campo no estorba a la venta común. */}
            {cobraAlgo && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--color-texto-suave)]">
                  Cuánto se cobra <span className="font-normal">(si se redondea)</span>
                </span>
                <input
                  inputMode="decimal"
                  value={cobradoTexto}
                  onChange={(e) => setCobradoTexto(e.target.value)}
                  placeholder={formatearPesos(calculado.aString())}
                  className="tabular h-11 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-lg outline-none transition-colors duration-150 focus:border-[var(--color-acento)] aria-[invalid=true]:border-[var(--color-error)]"
                />
              </label>
            )}

            {pideVuelto(medio) && cobraAlgo && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--color-texto-suave)]">
                    Con cuánto paga <span className="font-normal">(opcional)</span>
                  </span>
                  <input
                    inputMode="decimal"
                    value={recibidoTexto}
                    onChange={(e) => setRecibidoTexto(e.target.value)}
                    placeholder="justo"
                    className="tabular h-11 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-lg outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
                  />
                </label>

                {recibido !== null && (
                  <div className="flex items-baseline justify-between rounded-lg border border-[var(--color-borde)] px-4 py-2.5">
                    <span className="text-sm text-[var(--color-texto-suave)]">Vuelto</span>
                    <span
                      className={`tabular text-2xl font-bold ${
                        vuelto === null ? 'text-[var(--color-error)]' : ''
                      }`}
                    >
                      {vuelto === null ? 'no alcanza' : formatearPesos(vuelto.aString())}
                    </span>
                  </div>
                )}
              </div>
            )}

            {(error ?? impedimento) && (
              <p
                role="alert"
                className={
                  error
                    ? 'rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]'
                    : 'text-sm text-[var(--color-texto-suave)]'
                }
              >
                {error ?? impedimento}
              </p>
            )}

            {confirmando ? (
              <div
                role="alertdialog"
                aria-labelledby="seguro-devolucion"
                className="flex flex-col gap-3 rounded-lg border-2 border-[var(--color-error)] bg-[var(--color-error)]/10 p-4"
              >
                <p
                  id="seguro-devolucion"
                  className="flex items-start gap-2 text-sm font-semibold text-[var(--color-error)]"
                >
                  <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                  ¿Seguro? Vas a sacar {formatearPesos(calculado.valorAbsoluto().aString())} de la
                  caja para devolvérselos al cliente ({etiquetaDeMedio(medio).toLowerCase()}).
                </p>
                <p className="text-xs text-[var(--color-texto-suave)]">
                  Lo fallado queda en Cambios y devoluciones; lo que no le sirvió vuelve al stock.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    className="h-11 cursor-pointer rounded-lg border border-[var(--color-borde)] bg-[var(--color-superficie)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
                  >
                    Volver
                  </button>
                  <button
                    ref={botonSeguro}
                    type="button"
                    onClick={() => void confirmar()}
                    disabled={impedimento !== null || cobrando}
                    className="h-11 flex-1 cursor-pointer rounded-lg bg-[var(--color-error)] px-5 text-sm font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {cobrando
                      ? 'Registrando…'
                      : `Sí, devolver ${formatearPesos(calculado.valorAbsoluto().aString())}`}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={cerrar}
                  className="h-11 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
                >
                  Cancelar
                </button>
                <button
                  ref={botonCobrar}
                  type="button"
                  onClick={() => void confirmar()}
                  disabled={impedimento !== null || cobrando}
                  className={`h-11 flex-1 cursor-pointer rounded-lg px-5 text-sm font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 ${
                    devuelve ? 'bg-[var(--color-error)]' : 'bg-[var(--color-efectivo)]'
                  }`}
                >
                  {cobrando
                    ? 'Registrando…'
                    : devuelve
                      ? `Devolver ${formatearPesos(calculado.valorAbsoluto().aString())}`
                      : hayDevolucion && calculado.esCero()
                        ? 'Registrar el cambio'
                        : `Cobrar ${formatearPesos(total.aString())}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function BotonMedio({
  medio,
  atajo,
  elegido,
  onElegir,
}: {
  medio: MedioPago
  atajo: number
  elegido: boolean
  onElegir: () => void
}) {
  const sinClientes = requiereCliente(medio)

  return (
    <button
      type="button"
      onClick={onElegir}
      disabled={sinClientes}
      aria-pressed={elegido}
      title={sinClientes ? 'Los clientes de cuenta corriente todavía no están cargados' : undefined}
      className={`flex h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
        elegido
          ? 'border-[var(--color-efectivo)] bg-[var(--color-efectivo)]/10 font-semibold'
          : 'border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
      }`}
    >
      <span className="tabular grid size-5 shrink-0 place-items-center rounded border border-[var(--color-borde)] text-[0.625rem] text-[var(--color-texto-suave)]">
        {atajo}
      </span>
      <span className="truncate">{etiquetaDeMedio(medio)}</span>
    </button>
  )
}

function Comprobante({
  venta,
  onCerrar,
  botonRef,
}: {
  venta: VentaRegistrada
  onCerrar: () => void
  botonRef: React.RefObject<HTMLButtonElement | null>
}) {
  const devolvio = Dinero.desde(venta.total).esNegativo()

  return (
    <div className="flex flex-col gap-4 px-5 py-5">
      <div className="flex flex-col items-center gap-2 text-center">
        <span
          className={`grid size-12 place-items-center rounded-full ${
            devolvio
              ? 'bg-[var(--color-error)]/15 text-[var(--color-error)]'
              : 'bg-[var(--color-efectivo)]/15 text-[var(--color-efectivo)]'
          }`}
        >
          {devolvio ? (
            <Undo2 size={24} aria-hidden="true" />
          ) : (
            <Check size={26} aria-hidden="true" />
          )}
        </span>
        {devolvio && (
          <p className="text-sm font-semibold text-[var(--color-error)]">Se le devolvió</p>
        )}
        <p className={`tabular text-3xl font-bold ${devolvio ? 'text-[var(--color-error)]' : ''}`}>
          {formatearPesos(
            devolvio ? Dinero.desde(venta.total).valorAbsoluto().aString() : venta.total,
          )}
        </p>
        <p className="text-sm text-[var(--color-texto-suave)]">
          {etiquetaDeMedio(venta.medio)}
          {venta.repetida && ' · ya estaba registrada'}
        </p>
      </div>

      {venta.vuelto !== null && (
        <div className="flex items-baseline justify-between rounded-lg bg-[var(--color-superficie-2)] px-4 py-3">
          <span className="text-sm text-[var(--color-texto-suave)]">Vuelto</span>
          <span className="tabular text-2xl font-bold">{formatearPesos(venta.vuelto)}</span>
        </div>
      )}

      <button
        ref={botonRef}
        type="button"
        onClick={onCerrar}
        className="h-11 w-full cursor-pointer rounded-lg bg-[var(--color-acento)] text-sm font-semibold text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90"
      >
        Listo
      </button>
    </div>
  )
}

/**
 * Lo que se escribió en un campo de importe, o `null` si todavía no es uno.
 *
 * Se acepta como lo tipea cualquiera acá: el punto de los miles se tira y la
 * coma es el decimal. Mientras se está escribiendo, "17." no es un importe
 * y se devuelve `null` en vez de adivinarlo.
 */
function leerImporte(texto: string): Dinero | null {
  const limpio = texto.replace(/\./g, '').replace(',', '.').trim()
  if (limpio === '' || !/^\d+(\.\d{1,2})?$/.test(limpio)) return null
  return Dinero.desde(limpio)
}

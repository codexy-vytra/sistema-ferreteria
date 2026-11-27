'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Pencil, Search, Sigma, X } from 'lucide-react'
import { motivoParaNoGuardarFormula } from '../domain/formula-del-proveedor'
import type { FormulaListada } from '../application/formulas-de-proveedores'

export type RespuestaFormula = { ok: true } | { ok: false; error: string }

/**
 * El resumen de cómo cada proveedor calcula su costo.
 *
 * Contesta de un vistazo la pregunta que hasta ahora había que ir a buscar a
 * la planilla: por qué un artículo cuesta lo que cuesta. Cada renglón es un
 * proveedor con su cuenta escrita --cuánto descuenta, qué IVA agrega-- y el
 * cuenta escrita como se hace a mano --`costo × 1,21`-- y al lado, en
 * chico, de dónde sale ese número.
 *
 * Se abre desde la lista de precios a propósito. El momento en que uno se
 * pregunta por una fórmula es mirando un precio, no administrando
 * proveedores, y hacer el viaje hasta otra pantalla es lo que hace que la
 * duda quede sin contestar.
 *
 * Guardar una fórmula **no mueve ningún precio**: deja anotada la cuenta
 * para la próxima vez que se cargue un costo o un aumento.
 */
export function ModalFormulas({
  formulas,
  puedeEditar,
  onCerrar,
  onGuardar,
}: {
  formulas: readonly FormulaListada[]
  puedeEditar: boolean
  onCerrar: () => void
  onGuardar: (
    proveedorId: string,
    descuentoPct: string | null,
    ivaPct: string | null,
  ) => Promise<RespuestaFormula>
}) {
  const [filtro, setFiltro] = useState('')
  const [soloConFormula, setSoloConFormula] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [local, setLocal] = useState<readonly FormulaListada[]>(formulas)
  const buscador = useRef<HTMLInputElement>(null)

  useEffect(() => {
    buscador.current?.focus()
  }, [])

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editando !== null) setEditando(null)
        else onCerrar()
      }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar, editando])

  const visibles = useMemo(() => {
    const busca = filtro.trim().toLowerCase()
    return local.filter(
      (f) =>
        (!soloConFormula || f.tieneFormula) &&
        (busca === '' || f.nombre.toLowerCase().includes(busca)),
    )
  }, [local, filtro, soloConFormula])

  const conFormula = local.filter((f) => f.tieneFormula).length
  const articulosCubiertos = local
    .filter((f) => f.tieneFormula)
    .reduce((suma, f) => suma + f.articulos, 0)
  const articulosTotales = local.reduce((suma, f) => suma + f.articulos, 0)

  /** Reemplaza un renglón sin volver a pedir la lista entera al servidor. */
  function actualizar(listada: FormulaListada) {
    setLocal((antes) => antes.map((f) => (f.id === listada.id ? listada : f)))
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sigma size={17} aria-hidden="true" />
              Fórmulas de los proveedores
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-texto-suave)]">
              Cómo se llega del precio que factura cada proveedor al costo de la ferretería. Al
              costo se le aplica después el margen de cada artículo.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie-2)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--color-borde)] px-5 py-3">
          <div className="relative flex-1">
            <Search
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-texto-suave)]"
            />
            <input
              ref={buscador}
              type="search"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Buscar proveedor…"
              aria-label="Buscar proveedor"
              className="w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] py-1.5 pl-9 pr-3 text-sm outline-none focus:border-[var(--color-acento)]"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-texto-suave)]">
            <input
              type="checkbox"
              checked={soloConFormula}
              onChange={(e) => setSoloConFormula(e.target.checked)}
              className="cursor-pointer"
            />
            Solo los que tienen fórmula
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {visibles.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-[var(--color-texto-suave)]">
              Ningún proveedor coincide.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[var(--color-superficie-2)] text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--color-texto-suave)]">
                <tr>
                  <th className="px-5 py-2 text-left">Proveedor</th>
                  <th className="px-2 py-2 text-right">Arts.</th>
                  <th className="px-3 py-2 text-left">Fórmula</th>
                  <th className="px-3 py-2 text-left">De dónde sale</th>
                  {puedeEditar && <th className="w-10 px-2 py-2" />}
                </tr>
              </thead>
              <tbody>
                {visibles.map((f) =>
                  editando === f.id ? (
                    <RenglonEnEdicion
                      key={f.id}
                      formula={f}
                      onCancelar={() => setEditando(null)}
                      onGuardar={onGuardar}
                      onGuardado={(listada) => {
                        actualizar(listada)
                        setEditando(null)
                      }}
                    />
                  ) : (
                    <Renglon
                      key={f.id}
                      formula={f}
                      puedeEditar={puedeEditar}
                      onEditar={() => setEditando(f.id)}
                    />
                  ),
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="shrink-0 border-t border-[var(--color-borde)] px-5 py-3 text-xs text-[var(--color-texto-suave)]">
          <span className="tabular">{conFormula}</span> de{' '}
          <span className="tabular">{local.length}</span> proveedores con fórmula cargada, que
          cubren <span className="tabular">{articulosCubiertos}</span> de{' '}
          <span className="tabular">{articulosTotales}</span> artículos. Guardar una fórmula no
          cambia ningún precio.
        </div>
      </div>
    </div>
  )
}

function Renglon({
  formula,
  puedeEditar,
  onEditar,
}: {
  formula: FormulaListada
  puedeEditar: boolean
  onEditar: () => void
}) {
  return (
    <tr className="border-b border-[var(--color-borde)] last:border-0 hover:bg-[var(--color-superficie-2)]">
      <td className="px-5 py-2 font-medium">
        {formula.nombre}
        {formula.enDolares > 0 && (
          <span
            className="ml-2 rounded bg-[var(--color-superficie-2)] px-1.5 py-0.5 text-[0.625rem] font-semibold text-[var(--color-texto-suave)]"
            title={
              formula.cotizacion === null
                ? 'Factura en dólares pero no tiene cotización cargada'
                : `${formula.enDolares} artículos en dólares a $${formula.cotizacion}`
            }
          >
            USD {formula.cotizacion === null ? '· sin cotización' : formula.cotizacion}
          </span>
        )}
      </td>
      <td className="tabular px-2 py-2 text-right text-[var(--color-texto-suave)]">
        {formula.articulos}
      </td>
      <td
        className={`tabular px-3 py-2 ${
          formula.tieneFormula ? 'font-semibold' : 'text-[var(--color-texto-suave)]'
        }`}
      >
        {formula.explicacion}
      </td>
      <td className="px-3 py-2 text-xs text-[var(--color-texto-suave)]">
        {formula.detalle === '' ? 'se carga tal cual' : formula.detalle}
      </td>
      {puedeEditar && (
        <td className="px-2 py-2">
          <button
            type="button"
            onClick={onEditar}
            aria-label={`Editar la fórmula de ${formula.nombre}`}
            className="grid size-7 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie)] hover:text-[var(--color-texto)]"
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        </td>
      )}
    </tr>
  )
}

function RenglonEnEdicion({
  formula,
  onCancelar,
  onGuardar,
  onGuardado,
}: {
  formula: FormulaListada
  onCancelar: () => void
  onGuardar: (
    proveedorId: string,
    descuentoPct: string | null,
    ivaPct: string | null,
  ) => Promise<RespuestaFormula>
  onGuardado: (listada: FormulaListada) => void
}) {
  const [descuento, setDescuento] = useState(formula.descuentoPct ?? '')
  const [iva, setIva] = useState(formula.ivaPct ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const primero = useRef<HTMLInputElement>(null)

  useEffect(() => {
    primero.current?.focus()
    primero.current?.select()
  }, [])

  const limpio = (v: string) => (v.trim() === '' ? null : v.trim().replace(',', '.'))
  const impedimento = motivoParaNoGuardarFormula({
    descuentoPct: limpio(descuento),
    ivaPct: limpio(iva),
  })

  // La cuenta se muestra mientras se escribe: es la forma de darse cuenta de
  // que se tipeó 121 donde iba 21 antes de guardarlo sobre mil artículos.
  const factor = (() => {
    const d = limpio(descuento) === null ? 0 : Number(limpio(descuento))
    const i = limpio(iva) === null ? 0 : Number(limpio(iva))
    if (!Number.isFinite(d) || !Number.isFinite(i)) return null
    return ((1 - d / 100) * (1 + i / 100)).toFixed(4).replace('.', ',')
  })()

  async function guardar() {
    if (impedimento !== null || guardando) return
    setGuardando(true)
    setError(null)
    try {
      const r = await onGuardar(formula.id, limpio(descuento), limpio(iva))
      if (!r.ok) {
        setError(r.error)
        return
      }
      const d = limpio(descuento)
      const i = limpio(iva)
      const partes: string[] = []
      if (d !== null) partes.push(`${d.replace('.', ',')}% de descuento`)
      if (i !== null) partes.push(`IVA ${i.replace('.', ',')}%`)
      onGuardado({
        ...formula,
        descuentoPct: d,
        ivaPct: i,
        tieneFormula: partes.length > 0,
        factor: factor === null ? formula.factor : factor.replace(',', '.'),
        explicacion: partes.length === 0 ? 'costo' : `costo × ${factor}`,
        detalle: partes.join(' + '),
      })
    } catch {
      setError('No se pudo conectar con el servidor.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <tr className="border-b border-[var(--color-borde)] bg-[var(--color-superficie-2)] last:border-0">
      <td className="px-5 py-2 font-medium">{formula.nombre}</td>
      <td className="tabular px-2 py-2 text-right text-[var(--color-texto-suave)]">
        {formula.articulos}
      </td>
      <td className="px-3 py-2" colSpan={2}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-[var(--color-texto-suave)]">
            Descuento
            <input
              ref={primero}
              value={descuento}
              onChange={(e) => setDescuento(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void guardar()
              }}
              inputMode="decimal"
              placeholder="—"
              aria-label={`Descuento de ${formula.nombre}, en porciento`}
              className="tabular w-16 rounded-md border border-[var(--color-borde)] bg-[var(--color-fondo)] px-2 py-1 text-right text-sm text-[var(--color-texto)] outline-none focus:border-[var(--color-acento)]"
            />
            %
          </label>
          <label className="flex items-center gap-1.5 text-xs text-[var(--color-texto-suave)]">
            IVA
            <input
              value={iva}
              onChange={(e) => setIva(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void guardar()
              }}
              inputMode="decimal"
              placeholder="—"
              aria-label={`IVA de ${formula.nombre}, en porciento`}
              className="tabular w-16 rounded-md border border-[var(--color-borde)] bg-[var(--color-fondo)] px-2 py-1 text-right text-sm text-[var(--color-texto)] outline-none focus:border-[var(--color-acento)]"
            />
            %
          </label>
          {factor !== null && (
            <span className="tabular text-sm font-semibold">costo × {factor}</span>
          )}
          {(error ?? impedimento) !== null && (
            <span className="text-xs text-[var(--color-peligro)]">{error ?? impedimento}</span>
          )}
        </div>
      </td>
      <td className="px-2 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={impedimento !== null || guardando}
            aria-label="Guardar la fórmula"
            className="grid size-7 cursor-pointer place-items-center rounded-md text-[var(--color-efectivo)] hover:bg-[var(--color-superficie)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCancelar}
            aria-label="Cancelar"
            className="grid size-7 cursor-pointer place-items-center rounded-md text-[var(--color-texto-suave)] hover:bg-[var(--color-superficie)]"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  )
}

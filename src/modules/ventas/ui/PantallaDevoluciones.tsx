import Link from 'next/link'
import { Undo2 } from 'lucide-react'
import { formatearCantidad, formatearPesos } from '@/shared/ui/formato'
import { fechaLarga, horaCorta } from '@/shared/ui/fecha'
import { etiquetaDeMotivo, MOTIVOS_DEVOLUCION, type MotivoDevolucion } from '../domain/carrito'
import { resumirDevoluciones, type DevolucionRegistrada } from '../domain/devoluciones'
import { PERIODOS, etiquetaDePeriodo, type Periodo } from '../domain/periodo'

/**
 * Cambios y devoluciones: lo que los clientes trajeron de vuelta.
 *
 * Arriba, las tres cuentas que importan: cuánto hay para reclamar, cuánto
 * volvió al estante y cuánta plata salió. Abajo, cada renglón con lo que
 * hace falta para reclamarlo: qué es, qué tiene y a quién se le compra.
 *
 * Los filtros son enlaces y no estado de la pantalla: la dirección dice qué
 * se está mirando, así que se puede volver atrás o dejar la pestaña abierta
 * en "fallados de este mes".
 */
export function PantallaDevoluciones({
  devoluciones,
  periodo,
  motivo,
}: {
  devoluciones: readonly DevolucionRegistrada[]
  periodo: Periodo
  motivo: MotivoDevolucion | null
}) {
  const resumen = resumirDevoluciones(devoluciones)
  const enlace = (cambios: { periodo?: Periodo; motivo?: MotivoDevolucion | null }) => {
    const p = cambios.periodo ?? periodo
    const m = cambios.motivo === undefined ? motivo : cambios.motivo
    const params = new URLSearchParams({ periodo: p.toLowerCase() })
    if (m) params.set('motivo', m.toLowerCase())
    return `/devoluciones?${params.toString()}`
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto p-5">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {PERIODOS.map((cual) => (
          <Filtro key={cual} href={enlace({ periodo: cual })} elegido={periodo === cual}>
            {etiquetaDePeriodo(cual)}
          </Filtro>
        ))}
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-[var(--color-borde)]" />
        <Filtro href={enlace({ motivo: null })} elegido={motivo === null}>
          Todos
        </Filtro>
        {MOTIVOS_DEVOLUCION.map((m) => (
          <Filtro key={m} href={enlace({ motivo: m })} elegido={motivo === m}>
            {etiquetaDeMotivo(m)}
          </Filtro>
        ))}
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <Caja
          titulo="Fallados para reclamar"
          valor={String(resumen.fallados)}
          aclara="no volvieron al stock"
        />
        <Caja
          titulo="Volvieron al estante"
          valor={String(resumen.noLeSirvio)}
          aclara="no le sirvieron"
        />
        <Caja
          titulo="Plata devuelta"
          valor={formatearPesos(resumen.devuelto)}
          aclara="salió de la caja"
          rojo
        />
      </div>

      {devoluciones.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <Undo2 size={34} aria-hidden="true" className="text-[var(--color-borde-fuerte)]" />
          <p className="max-w-sm text-sm text-[var(--color-texto-suave)]">
            No hay devoluciones en este período. Se cargan desde el carrito: se agrega lo que el
            cliente trae y se lo pasa a devolución con el botón de la flecha.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--color-borde)]">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-[var(--color-superficie)] text-left text-[0.6875rem] uppercase tracking-wide text-[var(--color-texto-suave)]">
              <tr>
                <th className="px-3 py-2 font-semibold">Cuándo</th>
                <th className="px-3 py-2 font-semibold">Artículo</th>
                <th className="px-3 py-2 text-right font-semibold">Cant.</th>
                <th className="px-3 py-2 font-semibold">Motivo</th>
                <th className="px-3 py-2 font-semibold">Qué pasó</th>
                <th className="px-3 py-2 font-semibold">Proveedor</th>
                <th className="px-3 py-2 text-right font-semibold">Devuelto</th>
              </tr>
            </thead>
            <tbody>
              {devoluciones.map((d) => (
                <tr
                  key={d.id}
                  className={`border-t border-[var(--color-borde)]/60 align-top ${
                    d.anulada ? 'opacity-50' : ''
                  }`}
                >
                  <td className="tabular whitespace-nowrap px-3 py-2 text-xs text-[var(--color-texto-suave)]">
                    <span className="block text-[var(--color-texto)]">{fechaLarga(d.fecha)}</span>
                    {horaCorta(d.fecha)} · venta #{d.ventaNumero} · {d.vendedor}
                    {d.anulada && (
                      <span className="ml-1 font-medium text-[var(--color-error)]">anulada</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className="block">{d.nombre}</span>
                    <span className="tabular text-xs text-[var(--color-texto-suave)]">
                      {d.codigoInterno}
                    </span>
                  </td>
                  <td className="tabular px-3 py-2 text-right">
                    {formatearCantidad(Number(d.cantidad))}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${
                        d.motivo === 'FALLADO'
                          ? 'bg-[var(--color-error)]/15 text-[var(--color-error)]'
                          : 'bg-[var(--color-superficie-2)] text-[var(--color-texto)]'
                      }`}
                    >
                      {etiquetaDeMotivo(d.motivo)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {d.detalle ?? <span className="text-[var(--color-texto-suave)]">—</span>}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {d.proveedor ?? <span className="text-[var(--color-texto-suave)]">—</span>}
                  </td>
                  <td className="tabular whitespace-nowrap px-3 py-2 text-right font-semibold text-[var(--color-error)]">
                    {formatearPesos(d.importe)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Filtro({
  href,
  elegido,
  children,
}: {
  href: string
  elegido: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={elegido ? 'page' : undefined}
      className={`grid h-8 place-items-center rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ${
        elegido
          ? 'border-[var(--color-acento)] bg-[var(--color-acento)] text-[var(--color-sobre-acento)]'
          : 'border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
      }`}
    >
      {children}
    </Link>
  )
}

function Caja({
  titulo,
  valor,
  aclara,
  rojo = false,
}: {
  titulo: string
  valor: string
  aclara: string
  rojo?: boolean
}) {
  return (
    <div className="rounded-lg border border-[var(--color-borde)] bg-[var(--color-superficie)] px-4 py-3">
      <p className="text-xs text-[var(--color-texto-suave)]">{titulo}</p>
      <p className={`tabular mt-1 text-2xl font-bold ${rojo ? 'text-[var(--color-error)]' : ''}`}>
        {valor}
      </p>
      <p className="text-[0.6875rem] text-[var(--color-texto-suave)]">{aclara}</p>
    </div>
  )
}

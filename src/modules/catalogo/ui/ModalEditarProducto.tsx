'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { formatearPesos } from '@/shared/ui/formato'
import { COLORES } from '@/shared/dominio/color-del-producto'
import { pinturaDelProducto } from '@/shared/dominio/pintura-del-producto'
import type { ResultadoEdicion } from '@/modules/catalogo/contratos'

/**
 * Lo que la pantalla necesita saber del producto que se está editando.
 * Es un tipo propio para que este módulo no dependa del buscador.
 */
export interface ProductoEditable {
  codigoInterno: string
  nombre: string
  marca: string | null
  medida: string | null
  /** El color con el que se pinta la fila, como "#rrggbb". */
  color: string | null
  costo: string | null
  precioLista: string
  precioEfectivo: string
  activo: boolean
  stock: number
  /** Desde cuántas unidades hay que volver a pedirlo. */
  stockMinimo: number
  codigosExternos: string[]
  /** De dónde sale el costo, si no se carga a mano. Ver `CostoQueSaleDeOtro`. */
  costoQueSale?: CostoQueSaleDeOtro | null
}

/**
 * Un costo que sale de la medida cerrada: la celda en rojo de la planilla.
 *
 * No se toca a mano --lo pisaría la próxima actualización de la medida
 * cerrada--. Si sale de la caja del mismo artículo, lo que se carga es el
 * costo de la caja, que es lo que figura en la factura.
 */
export interface CostoQueSaleDeOtro {
  /** "551 TACO DE NYLON SX 8 x 500 ÷ 500", "su caja ×200 ÷ 20". */
  explicacion: string
  /** La caja de la que sale, si es del mismo artículo. */
  caja: { cantidad: number; costo: string | null } | null
}

/**
 * Edición de un producto.
 *
 * El precio de contado no se edita: se muestra calculado y se actualiza al
 * cambiar el de lista. Tener dos campos para el mismo número termina en que no
 * coinciden y nadie sabe cuál vale.
 */
export function ModalEditarProducto({
  producto,
  puedeVerCostos,
  onCerrar,
  onGuardar,
}: {
  producto: ProductoEditable
  puedeVerCostos: boolean
  onCerrar: () => void
  onGuardar: (datos: unknown) => Promise<ResultadoEdicion>
}) {
  const [nombre, setNombre] = useState(producto.nombre)
  const [marca, setMarca] = useState(producto.marca ?? '')
  const [medida, setMedida] = useState(producto.medida ?? '')
  const [color, setColor] = useState<string | null>(producto.color)
  const [costo, setCosto] = useState(producto.costo ?? '0')
  const sale = producto.costoQueSale ?? null
  const costoOriginalDeLaCaja = sale?.caja?.costo ?? ''
  const [costoDeLaCaja, setCostoDeLaCaja] = useState(costoOriginalDeLaCaja)
  const [precioLista, setPrecioLista] = useState(producto.precioLista)
  const [stock, setStock] = useState(String(producto.stock))
  const [stockMinimo, setStockMinimo] = useState(String(producto.stockMinimo))
  const [activo, setActivo] = useState(producto.activo)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const dialogoRef = useRef<HTMLDivElement>(null)
  const primerCampoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    primerCampoRef.current?.focus()
  }, [])

  // Escape cierra, como cualquier capa que tape la pantalla.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const resultado = await onGuardar({
        codigoInterno: producto.codigoInterno,
        nombre,
        marca: marca.trim() === '' ? null : marca.trim(),
        medida: medida.trim() === '' ? null : medida.trim(),
        color,
        costo,
        precioLista,
        stock,
        stockMinimo,
        activo,
        // Solo si se cambió: así un retoque al nombre no recalcula nada.
        costoDeLaCaja:
          sale?.caja && costoDeLaCaja.trim() !== '' && costoDeLaCaja !== costoOriginalDeLaCaja
            ? costoDeLaCaja
            : null,
      })
      if (resultado.ok) onCerrar()
      else setError(resultado.error)
    } catch {
      setError('No se pudo guardar. Revisá la conexión e intentá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      // Un clic en el fondo cierra, pero solo si fue en el fondo: un arrastre
      // que termina afuera no debería tirar abajo lo que se estaba escribiendo.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-edicion"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--color-borde)] bg-[var(--color-superficie)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-borde)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="titulo-edicion" className="text-base font-semibold">
              Modificar producto
            </h2>
            <p className="tabular mt-0.5 text-xs text-[var(--color-texto-suave)]">
              Código {producto.codigoInterno}
              {producto.codigosExternos.length > 0 && (
                <> · proveedor {producto.codigosExternos.join(' · ')}</>
              )}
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

        <form onSubmit={enviar} className="flex flex-col gap-4 px-5 py-4">
          <Campo etiqueta="Nombre">
            <input
              ref={primerCampoRef}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className={claseInput}
            />
          </Campo>

          <div className="grid grid-cols-2 gap-4">
            <Campo etiqueta="Marca">
              <input
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                placeholder="sin marca"
                className={claseInput}
              />
            </Campo>
            <Campo etiqueta="Medida">
              <input
                value={medida}
                onChange={(e) => setMedida(e.target.value)}
                placeholder="1/2, 4LT, 45 x 0,65"
                className={claseInput}
              />
            </Campo>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {puedeVerCostos && (
              <Campo etiqueta="Costo">
                {/* Un costo que sale de la medida cerrada no se escribe: se
                    lee. Escribirlo duraría hasta la próxima vez que se
                    actualice el rollo o la caja. */}
                <input
                  inputMode="decimal"
                  value={costo}
                  onChange={(e) => setCosto(e.target.value)}
                  readOnly={sale !== null}
                  aria-describedby={sale ? 'costo-que-sale' : undefined}
                  className={`${claseInput} tabular ${
                    sale
                      ? 'cursor-not-allowed border-[var(--color-error)]/50 text-[var(--color-error)]'
                      : ''
                  }`}
                />
              </Campo>
            )}
            <Campo etiqueta="Precio de lista">
              <input
                inputMode="decimal"
                value={precioLista}
                onChange={(e) => setPrecioLista(e.target.value)}
                className={`${claseInput} tabular`}
              />
            </Campo>
          </div>

          {puedeVerCostos && sale && (
            <div
              id="costo-que-sale"
              className="flex flex-col gap-2 rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/5 px-3 py-2.5 text-xs"
            >
              <p>
                <span className="font-semibold text-[var(--color-error)]">El costo sale de </span>
                {sale.explicacion}.{' '}
                <span className="text-[var(--color-texto-suave)]">
                  {sale.caja
                    ? 'Cargá el de la caja: este se recalcula solo y mantiene su ganancia.'
                    : 'Cambiá el de la medida cerrada: este se recalcula solo.'}
                </span>
              </p>
              {sale.caja && (
                <Campo etiqueta={`Costo de la caja ×${sale.caja.cantidad}`}>
                  <input
                    inputMode="decimal"
                    value={costoDeLaCaja}
                    onChange={(e) => setCostoDeLaCaja(e.target.value)}
                    placeholder="sin cargar"
                    className={`${claseInput} tabular`}
                  />
                </Campo>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Campo etiqueta="Stock">
              <input
                inputMode="decimal"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className={`${claseInput} tabular`}
              />
            </Campo>
            {/* El mínimo es por artículo porque no hay uno que sirva para
                todo: quedarse con veinte bolsas de cemento es normal y con
                veinte inodoros es muchísimo. Cuando el stock llega acá, el
                artículo se anota solo en la lista de pedidos. */}
            <Campo etiqueta="Mínimo para pedir">
              <input
                inputMode="decimal"
                value={stockMinimo}
                onChange={(e) => setStockMinimo(e.target.value)}
                className={`${claseInput} tabular`}
              />
            </Campo>
          </div>

          <ElegirColor color={color} alElegir={setColor} />

          <div className="rounded-lg bg-[var(--color-superficie-2)] px-3 py-2.5 text-sm">
            <span className="text-[var(--color-texto-suave)]">Precio de contado: </span>
            <span className="tabular font-semibold">{formatearPesos(producto.precioEfectivo)}</span>
            <p className="mt-1 text-xs text-[var(--color-texto-suave)]">
              Lo calcula el sistema a partir del precio de lista. Se actualiza al guardar.
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="size-4 cursor-pointer accent-[var(--color-acento)]"
            />
            Producto activo (se muestra y se puede vender)
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCerrar}
              className="h-10 cursor-pointer rounded-lg border border-[var(--color-borde)] px-4 text-sm transition-colors duration-150 hover:bg-[var(--color-superficie-2)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="h-10 cursor-pointer rounded-lg bg-[var(--color-acento)] px-5 text-sm font-medium text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/**
 * El color con el que se pinta la fila del artículo.
 *
 * Los botones se muestran con el color tal cual va a quedar en la lista, y
 * con la letra que la lista va a usar encima: así se ve de una si el tono
 * elegido deja leer el nombre del producto.
 */
function ElegirColor({
  color,
  alElegir,
}: {
  color: string | null
  alElegir: (color: string | null) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-[var(--color-texto-suave)]">
        Color de la fila
        <span className="ml-2 font-normal">{color === null ? 'sin pintar' : color}</span>
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          title="Sin pintar: la fila queda como las demás"
          aria-pressed={color === null}
          onClick={() => alElegir(null)}
          className={`h-7 cursor-pointer rounded-full px-3 text-xs transition-colors duration-150 ${
            color === null
              ? 'bg-[var(--color-acento)] text-[var(--color-sobre-acento)]'
              : 'border border-[var(--color-borde)] hover:bg-[var(--color-superficie-2)]'
          }`}
        >
          Ninguno
        </button>
        {PALETA.map((c) => (
          <button
            key={c.nombre}
            type="button"
            title={c.nombre}
            aria-label={c.nombre}
            aria-pressed={color === c.css}
            onClick={() => alElegir(c.css)}
            className={`grid size-7 cursor-pointer place-items-center rounded-full text-[0.625rem] font-semibold transition-transform duration-150 hover:scale-110 ${
              color === c.css
                ? 'ring-2 ring-[var(--color-acento)] ring-offset-2 ring-offset-[var(--color-superficie)]'
                : 'ring-1 ring-[var(--color-borde-fuerte)]'
            }`}
            style={{ background: c.css, color: pinturaDelProducto(c.css)?.letra }}
          >
            Aa
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Los colores que se ofrecen a mano.
 *
 * Son los de la paleta, menos el transparente, que no es un color con el
 * que se pueda pintar una fila.
 */
const PALETA = COLORES.filter((c) => c.css.startsWith('#'))

const claseInput =
  'h-10 w-full rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-sm outline-none transition-colors duration-150 focus:border-[var(--color-acento)]'

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-[var(--color-texto-suave)]">{etiqueta}</span>
      {children}
    </label>
  )
}

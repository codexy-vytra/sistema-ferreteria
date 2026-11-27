import { Prisma, type PrismaClient } from '@prisma-cliente'
import type { Snapshot } from '@/modules/catalogo/contratos'
import { separarCodigos } from '@/shared/dominio/codigos-en-nombre'
import type { RepoCatalogo } from '../application/puertos'

/** Un renglón del catálogo, como lo devuelve la consulta. */
interface FilaDelCatalogo {
  codigoInterno: string
  nombre: string
  marca: string | null
  color: string | null
  colorLetra: string | null
  abreGrupo: boolean
  medida: string | null
  subcategoria: string | null
  subdivision: string | null
  precioActualizadoEn: Date | null
  codigosExternos: string[]
  textoBusqueda: string
  /** El dinero sale de la base como texto: nunca pasa por un number. */
  precioLista: string
  precioEfectivo: string
  unidadesPorPrecio: number | null
  costo: string
  stock: number
  stockMinimo: number
  controlaStock: boolean
  activo: boolean
  popularidad: number
  rev: bigint
  codigoProveedor: string | null
  proveedor: string | null
  otros: OtroPrecioDeLaFila[]
  costoDesdeCodigo: string | null
  costoDesdePrecioId: string | null
  costoDivisor: string | null
}

interface OtroPrecioDeLaFila {
  i: string
  c: number
  u: string
  p: string | null
  n: string | null
  l: string
  e: string
  k: string | null
}

export function crearRepoCatalogo(prisma: PrismaClient): RepoCatalogo {
  return {
    async version() {
      // Una sola pasada y por índice: es lo que se pregunta cada vez que
      // alguien vuelve a la lista, y tiene que costar milisegundos.
      const [fila] = await prisma.$queryRaw<{ rev: bigint | null; total: number }[]>`
        SELECT MAX("rev") AS rev,
               (COUNT(*) FILTER (WHERE "eliminadoEn" IS NULL))::int AS total
          FROM "Producto"
      `
      return { rev: (fila?.rev ?? 0n).toString(), total: fila?.total ?? 0 }
    },

    async snapshot(conCostos, opciones = {}): Promise<Snapshot> {
      const parcial = opciones.primeros !== undefined
      const encontradas = await leerCatalogo(prisma, opciones.primeros)

      // El principio de la lista termina donde termina una sección: la última,
      // cortada a la mitad, se ordenaría distinto que entera y los renglones
      // saltarían de lugar cuando llega el resto.
      const filas = parcial ? sinLaSeccionCortada(encontradas) : encontradas
      const total = parcial
        ? await prisma.producto.count({ where: { eliminadoEn: null } })
        : filas.length

      // El rev más alto identifica la versión del catálogo. Se calcula acá y no
      // con un max() aparte para no pagar una segunda consulta.
      let rev = 0n
      for (const f of filas) if (f.rev > rev) rev = f.rev

      return {
        rev: rev.toString(),
        generadoEn: new Date().toISOString(),
        total,
        parcial,
        incluyeCostos: conCostos,
        productos: filas.map((f) => {
          // El nombre viaja sin los códigos para que la lista se lea limpia;
          // los códigos van aparte y la pantalla los muestra al pasar el mouse.
          const codigos = f.codigosExternos
          const nombre = codigos.length > 0 ? separarCodigos(f.nombre).nombre : f.nombre
          return {
            c: f.codigoInterno,
            n: nombre,
            x: codigos,
            // La marca es la marca. El proveedor va en su propia columna: la
            // planilla los tenía mezclados y eran dos cosas distintas.
            m: f.marca,
            co: f.color,
            cl: f.colorLetra,
            ag: f.abreGrupo,
            u: f.subcategoria,
            v: f.subdivision,
            f: f.precioActualizadoEn?.toISOString() ?? null,
            d: f.medida,
            t: f.textoBusqueda,
            // Los importes viajan como string: pasarlos a number perdería
            // centavos en silencio, y acá el número es el precio que se le
            // canta al cliente.
            l: f.precioLista,
            e: f.precioEfectivo,
            un: f.unidadesPorPrecio,
            ot: f.otros.map((o) => ({
              i: o.i,
              // La cantidad no es dinero: 100 unidades o medio kilo entran
              // exactos en un number. Los precios siguen viajando como string.
              c: o.c,
              u: o.u === 'KG' ? ('KG' as const) : ('UN' as const),
              p: o.p,
              n: o.n,
              l: o.l,
              e: o.e,
              k: conCostos ? o.k : null,
            })),
            // Un divisor sin medida cerrada es una que se borró: entonces el
            // costo vuelve a cargarse a mano.
            cd:
              f.costoDivisor !== null &&
              (f.costoDesdeCodigo !== null || f.costoDesdePrecioId !== null)
                ? {
                    c: f.costoDesdeCodigo,
                    i: f.costoDesdePrecioId,
                    d: sinCerosDeMas(f.costoDivisor),
                  }
                : null,
            k: conCostos ? f.costo : null,
            s: f.stock,
            sm: f.stockMinimo,
            cs: f.controlaStock,
            a: f.activo,
            g: f.proveedor,
            // El código con el que ESTE proveedor identifica el artículo. Es
            // el que hay que cantarle al pedirlo, y el que se muestra primero.
            q: f.codigoProveedor,
            p: f.popularidad,
          }
        }),
      }
    },
  }
}

/**
 * Lee el catálogo en UNA consulta.
 *
 * Con `findMany` y sus relaciones eran tres: los productos, y después el
 * proveedor y los otros precios con un `IN` de siete mil parámetros cada
 * una. Es caro en cualquier base --siete mil valores para ligar y comparar--
 * y en la de desarrollo además chocaba con otras consultas. Así es una sola
 * ida y vuelta, y los otros precios llegan ya armados como lista.
 *
 * Por `orden` y no por código: el código es la identidad y se queda quieto,
 * el orden es dónde va en la lista y se puede mover.
 */
async function leerCatalogo(
  prisma: PrismaClient,
  primeros: number | undefined,
): Promise<FilaDelCatalogo[]> {
  return prisma.$queryRaw<FilaDelCatalogo[]>`
    SELECT p."codigoInterno", p."nombre", p."marca", p."color", p."colorLetra", p."abreGrupo",
           p."medida", p."subcategoria", p."subdivision", p."precioActualizadoEn",
           p."codigosExternos", p."textoBusqueda",
           p."precioLista"::text AS "precioLista", p."precioEfectivo"::text AS "precioEfectivo",
           p."unidadesPorPrecio", p."costo"::text AS "costo",
           p."stock"::float8 AS "stock", p."stockMinimo"::float8 AS "stockMinimo",
           p."controlaStock", p."activo", p."popularidad", p."rev",
           v."codigoProveedor", v."proveedor",
           COALESCE(o."otros", '[]'::json) AS "otros",
           cd."codigoInterno" AS "costoDesdeCodigo", p."costoDesdePrecioId",
           p."costoDivisor"::text AS "costoDivisor"
      FROM "Producto" p
      LEFT JOIN "Producto" cd ON cd."id" = p."costoDesdeId"
      LEFT JOIN LATERAL (
        SELECT pp."codigoProveedor", pr."nombre" AS "proveedor"
          FROM "ProductoProveedor" pp
          JOIN "Proveedor" pr ON pr."id" = pp."proveedorId"
         WHERE pp."productoId" = p."id" AND pp."esPrincipal"
         LIMIT 1
      ) v ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(
                 json_build_object(
                   'i', q."id", 'c', q."cantidad"::float8, 'u', q."unidad", 'p', q."presentacion",
                   'n', q."nota", 'l', q."precioLista"::text, 'e', q."precioEfectivo"::text,
                   'k', q."costo"::text
                 )
                 ORDER BY q."orden", q."cantidad"
               ) AS "otros"
          FROM "PrecioPorCantidad" q
         WHERE q."productoId" = p."id"
      ) o ON true
     WHERE p."eliminadoEn" IS NULL
     ORDER BY p."orden"
     ${primeros === undefined ? Prisma.empty : Prisma.sql`LIMIT ${primeros}`}
  `
}

/**
 * Saca del final los de la última sección, que puede haber quedado cortada.
 *
 * Si todo lo leído es de una sola sección --una muy larga al principio de la
 * lista-- se deja como está: mejor un orden que se acomoda después que una
 * pantalla vacía.
 */
function sinLaSeccionCortada<T extends { subcategoria: string | null }>(productos: T[]): T[] {
  const ultima = productos.at(-1)?.subcategoria
  let corte = productos.length
  while (corte > 0 && productos[corte - 1]!.subcategoria === ultima) corte--
  return corte > 0 ? productos.slice(0, corte) : productos
}

/**
 * El divisor sin los ceros que agrega la columna: "500.0000" es "500".
 *
 * La base lo guarda con cuatro decimales y lo devuelve así como texto; en la
 * pantalla tiene que decir "÷ 500", no "÷ 500,0000".
 */
function sinCerosDeMas(divisor: string): string {
  return divisor.includes('.') ? divisor.replace(/0+$/, '').replace(/\.$/, '') : divisor
}

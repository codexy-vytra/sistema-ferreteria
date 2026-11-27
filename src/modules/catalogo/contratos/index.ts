import { z } from 'zod'

/**
 * Contrato público del catálogo.
 *
 * El navegador se baja el catálogo entero una vez y después busca sin volver a
 * pedir nada. Con ~7.500 artículos eso es la diferencia entre una búsqueda de
 * 1 ms y una de 150 ms por cada tecla, con un cliente esperando enfrente.
 *
 * Las claves son de una letra a propósito. Repetidas 7.500 veces, `codigoInterno`
 * contra `c` son unos 100 KB de diferencia antes de comprimir. Es el único lugar
 * del proyecto donde se sacrifica legibilidad por tamaño, y por eso está acá
 * encapsulado: el resto del código usa `ProductoBuscable`, con nombres enteros.
 */
export const productoSnapshotSchema = z.object({
  /** código interno */
  c: z.string(),
  /** nombre, ya sin los códigos que la planilla le dejó pegados adentro */
  n: z.string(),
  /** códigos de proveedor que estaban dentro del nombre */
  x: z.array(z.string()),
  /** marca */
  m: z.string().nullable(),
  /** el color elegido a mano; `null` deja que lo deduzca el nombre */
  co: z.string().nullable(),
  /** arriba de este artículo la planilla deja un renglón en blanco */
  ag: z.boolean(),
  /** el color de la letra, cuando la planilla lo dice */
  cl: z.string().nullable(),
  /** subcategoría: la sección de la lista a la que pertenece */
  u: z.string().nullable(),
  /** subdivisión: el segundo nivel adentro de la sección (el calibre, el tipo) */
  v: z.string().nullable(),
  /** cuándo cambió el precio por última vez, en ISO */
  f: z.string().nullable(),
  /** medida */
  d: z.string().nullable(),
  /** texto normalizado para buscar */
  t: z.string(),
  /** precio de lista, como string */
  l: z.string(),
  /** precio en efectivo, como string */
  e: z.string(),
  /**
   * De cuántas unidades es el precio de arriba. Ausente es por unidad.
   *
   * La tornillería no se vende de a una: el precio del mostrador es por 10.
   * Sin esto, "$ 287,51" al lado de un tornillo parece el precio de UN
   * tornillo y es el de diez.
   */
  un: z.number().nullable(),
  /**
   * El mismo artículo a otras cantidades: por 100, por caja, por kilo.
   *
   * c: cantidad · u: "UN" o "KG" · p: presentación ("caja") · n: nota ·
   * l / e: precio de lista y de efectivo · k: costo, con la misma regla que
   * el del producto (ausente si quien pide no ve costos).
   */
  ot: z.array(
    z.object({
      /** El id, para poder dejarlo al día sin recargar cuando cambia. */
      i: z.string(),
      c: z.number(),
      u: z.enum(['UN', 'KG']),
      p: z.string().nullable(),
      n: z.string().nullable(),
      l: z.string(),
      e: z.string(),
      k: z.string().nullable(),
    }),
  ),
  /**
   * De dónde sale el costo, si no se carga a mano: la medida cerrada.
   *
   * c: el código del artículo del que sale (el rollo) · i: el id de la
   * cantidad del mismo artículo de la que sale (la caja) · d: el divisor.
   * Uno de los dos, c o i. No dice ningún costo: solo de dónde sale.
   */
  cd: z
    .object({ c: z.string().nullable(), i: z.string().nullable(), d: z.string() })
    .nullable(),
  /**
   * Costo, como string.
   *
   * Viaja solo si quien pide el catálogo tiene permiso para ver costos. A un
   * vendedor no se le manda y se le oculta en la pantalla: se le manda ausente,
   * porque esconder un dato que igual viajó no es esconderlo.
   */
  k: z.string().nullable(),
  /** stock */
  s: z.number(),
  /** desde cuántas unidades hay que volver a pedirlo */
  sm: z.number(),
  /** si se cuenta por unidad; `false` en lo que se vende a granel */
  cs: z.boolean(),
  /** activo */
  a: z.boolean(),
  /** grupo o proveedor al que pertenece en la lista */
  g: z.string().nullable(),
  /** el código con el que ese proveedor identifica el artículo */
  q: z.string().nullable(),
  /** popularidad: desempata el orden de los resultados */
  p: z.number(),
})

export type ProductoSnapshot = z.infer<typeof productoSnapshotSchema>

export const snapshotSchema = z.object({
  /**
   * Versión del catálogo: el `rev` más alto de todos los productos.
   * Es lo que permite preguntar "¿cambió algo?" sin bajarse todo de nuevo.
   */
  rev: z.string(),
  generadoEn: z.string(),
  /** Cuántos productos tiene el catálogo entero, aunque esta respuesta sea parcial. */
  total: z.number(),
  /**
   * Si es solo el principio de la lista.
   *
   * Al entrar se pide primero lo que entra en pantalla, para mostrar algo en
   * el acto, y el resto llega atrás.
   */
  parcial: z.boolean(),
  /** Si el catálogo incluye los costos, según el permiso de quien lo pidió. */
  incluyeCostos: z.boolean(),
  productos: z.array(productoSnapshotSchema),
})

export type Snapshot = z.infer<typeof snapshotSchema>

/**
 * Lo que se puede cambiar de un producto desde la pantalla.
 *
 * El precio de efectivo NO está: lo calcula el motor de precios a partir del
 * de lista. Dejarlo editar a mano sería tener dos fuentes para el mismo número
 * y descubrir la diferencia recién cuando no coincide con lo que se cobró.
 */
export const edicionProductoSchema = z.object({
  codigoInterno: z.string().min(1),
  nombre: z.string().trim().min(2, 'El nombre no puede quedar vacío').max(200),
  marca: z.string().trim().max(80).nullable(),
  medida: z.string().trim().max(40).nullable(),
  /** El color con el que se pinta la fila, como "#rrggbb". */
  color: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^#[0-9a-f]{6}$/, 'El color tiene que ser un #rrggbb')
    .nullable(),
  // El dinero viaja como string, siempre. Se admite coma o punto porque es
  // como se tipea acá.
  costo: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,4})?$/, 'Poné un número, por ejemplo 1234,56')
    .transform((v) => v.replace(',', '.')),
  precioLista: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,2})?$/, 'Poné un número, por ejemplo 1234,56')
    .transform((v) => v.replace(',', '.')),
  /**
   * Cuántas hay y desde cuántas hay que pedir.
   *
   * Van como string por lo mismo que el dinero: se tipean con coma y la
   * cantidad admite tres decimales, porque hay cosas que se venden por
   * metro y por kilo.
   */
  stock: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,3})?$/, 'Poné una cantidad, por ejemplo 12 o 2,5')
    .transform((v) => v.replace(',', '.')),
  stockMinimo: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,3})?$/, 'Poné una cantidad, por ejemplo 20')
    .transform((v) => v.replace(',', '.')),
  activo: z.boolean(),
  /**
   * El costo de la caja, cuando el del artículo sale de ella.
   *
   * Es lo que figura en la factura y lo que se actualiza: el tornillo por 10
   * se recalcula solo. Ausente en el resto de los artículos.
   */
  costoDeLaCaja: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,4})?$/, 'Poné un número, por ejemplo 1234,56')
    .transform((v) => v.replace(',', '.'))
    .nullable()
    .default(null),
})

export type EdicionProducto = z.infer<typeof edicionProductoSchema>

/**
 * Lo que vuelve de guardar un producto.
 *
 * Trae el artículo entero y no solo el precio para que la lista lo
 * reemplace en el lugar. Antes recargaba la página: con 7.400 artículos eso
 * es volver a bajar el catálogo y rearmar el índice de búsqueda, varios
 * segundos cada vez, y corrigiendo veinte precios seguidos se vuelve
 * inusable.
 */
export type ResultadoEdicion =
  | {
      ok: true
      precioEfectivo: string
      producto: ProductoEditado
      /**
       * Los artículos que sacan su costo de este y se recalcularon.
       *
       * Si se tocó la medida cerrada --el rollo, la caja--, los derivados
       * cambian con ella, y la lista los tiene que mostrar al día sin
       * recargar.
       */
      derivados: PrecioRecalculado[]
      /** La caja de la que sale el costo, si se le cambió el costo. */
      caja: CajaRecalculada | null
    }
  | { ok: false; error: string }

/** La caja de un artículo, con el costo y los precios que quedaron. */
export interface CajaRecalculada {
  id: string
  costo: string
  precioLista: string
  precioEfectivo: string
}

/** Un artículo cuyo costo y precio se recalcularon por su medida cerrada. */
export interface PrecioRecalculado {
  codigoInterno: string
  costo: string
  precioLista: string
  precioEfectivo: string
  /** ISO: el precio cambió recién, y la columna de la fecha lo tiene que decir. */
  precioActualizadoEn: string
}

/** Los campos que cambian al editar, para dejar la lista al día. */
export interface ProductoEditado {
  codigoInterno: string
  nombre: string
  marca: string | null
  medida: string | null
  color: string | null
  costo: string
  precioLista: string
  precioEfectivo: string
  activo: boolean
  stock: number
  stockMinimo: number
  /** ISO, o `null` si el producto nunca tuvo fecha de precio. */
  precioActualizadoEn: string | null
  textoBusqueda: string
}

/**
 * Renombrar una sección de la lista.
 *
 * Toca todos los artículos de esa sección de una vez: la subcategoría no es
 * una tabla, es un texto repetido en cada producto. Se hace así porque viene
 * de la planilla, donde tampoco es una entidad: es un renglón de encabezado.
 */
export const renombreSubcategoriaSchema = z.object({
  anterior: z.string().trim().min(1).max(120),
  nueva: z
    .string()
    .trim()
    .min(2, 'El nombre de la sección no puede quedar vacío')
    .max(120, 'Ese nombre es demasiado largo'),
})

export type RenombreSubcategoria = z.infer<typeof renombreSubcategoriaSchema>

export type ResultadoRenombre =
  { ok: true; afectados: number; nueva: string } | { ok: false; error: string }

/**
 * Renombrar una subsección de la lista.
 *
 * Lleva la sección adentro porque la subdivisión no es única por sí sola:
 * "1/8" existe abajo de TORNILLOS y abajo de MECHAS, y son dos cosas
 * distintas. Sin acotar, renombrar una cambiaría las dos.
 *
 * Solo se pueden renombrar las subsecciones que la planilla marcó y quedaron
 * guardadas. Las que la lista deduce de los nombres se recalculan en cada
 * pantalla y no existen en ningún lado que se pueda escribir.
 */
export const renombreSubdivisionSchema = z.object({
  /** `null` es válido: los artículos sin sección también se subdividen. */
  subcategoria: z.string().trim().max(120).nullable(),
  anterior: z.string().trim().min(1).max(120),
  nueva: z
    .string()
    .trim()
    .min(2, 'El nombre de la subsección no puede quedar vacío')
    .max(120, 'Ese nombre es demasiado largo'),
})

export type RenombreSubdivision = z.infer<typeof renombreSubdivisionSchema>

/**
 * Mover artículos de categoría o de subcategoría.
 *
 * Es UNA operación que cubre todo lo que hace falta para acomodar la lista a
 * mano: crear una categoría —escribiendo un nombre que no existe—, mover
 * artículos a otra, sacarlos de la que tenían —dejándola vacía— y correr
 * dónde empieza una, que es lo que más cuesta explicar y lo que más se usa.
 *
 * El alcance es lo que la hace poderosa y también lo que la hace peligrosa,
 * así que se elige a mano y la pantalla dice cuántos artículos toca antes de
 * apretar.
 */
export const ALCANCES_DE_ORGANIZACION = ['UNO', 'DESDE_ACA', 'SUBCATEGORIA', 'CATEGORIA'] as const

export type AlcanceDeOrganizacion = (typeof ALCANCES_DE_ORGANIZACION)[number]

export const organizacionSchema = z.object({
  /** El artículo desde el que se mira: define la sección y el punto de corte. */
  codigoInterno: z.string().trim().min(1).max(60),
  alcance: z.enum(ALCANCES_DE_ORGANIZACION),
  /** `null` saca el artículo de toda categoría. */
  categoria: z
    .string()
    .trim()
    .max(120, 'Ese nombre es demasiado largo')
    .nullable()
    .transform((v) => (v === '' ? null : v)),
  subcategoria: z
    .string()
    .trim()
    .max(120, 'Ese nombre es demasiado largo')
    .nullable()
    .transform((v) => (v === '' ? null : v)),
})

export type Organizacion = z.infer<typeof organizacionSchema>

export type ResultadoOrganizar = { ok: true; afectados: number } | { ok: false; error: string }

/**
 * Correr una categoría a otro lugar de la lista.
 *
 * `antesDe` es la categoría delante de la cual va. `null` la manda al final.
 */
export const movimientoDeCategoriaSchema = z.object({
  categoria: z.string().trim().min(1).max(120),
  antesDe: z.string().trim().max(120).nullable(),
})

export type MovimientoDeCategoria = z.infer<typeof movimientoDeCategoriaSchema>

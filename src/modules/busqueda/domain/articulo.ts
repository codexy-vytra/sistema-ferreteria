/**
 * Lo que el buscador necesita saber de un artículo.
 *
 * Es un tipo propio de este módulo y no el del catálogo a propósito: el motor
 * de búsqueda no tiene por qué conocer el modelo de productos. Indexa "cosas
 * con código, nombre y texto buscable", y quien lo usa le acerca sus datos con
 * esta forma.
 *
 * El precio y el stock viajan solo para mostrarlos en el resultado: el buscador
 * nunca hace cuentas con ellos, y por eso el dinero sigue siendo string.
 */
export interface ArticuloBuscable {
  codigoInterno: string
  nombre: string
  marca: string | null
  /** El color elegido a mano. `null` deja que lo deduzca el nombre. */
  color: string | null
  /** Arriba de este artículo la planilla deja un renglón en blanco. */
  abreGrupo: boolean
  /** El color de la letra, cuando la planilla lo dice. */
  colorLetra: string | null
  medida: string | null
  /** Sección de la lista: "CINTAS AISLANTES", "DISCOS DIAMANTADOS". */
  subcategoria: string | null
  /** Segundo nivel adentro de la sección: el calibre, el tipo. */
  subdivision: string | null
  /** Cuándo cambió el precio por última vez, en ISO. */
  precioActualizadoEn: string | null
  /** Códigos de proveedor que venían pegados al nombre. */
  codigosExternos: string[]
  /** Null cuando quien mira no tiene permiso para ver costos. */
  costo: string | null
  /**
   * De dónde sale el costo, si no se carga a mano: la medida cerrada.
   *
   * Es la celda en rojo de la planilla. `codigo` es el artículo del que sale
   * (el rollo); `cantidadId`, la cantidad del mismo artículo (la caja).
   */
  costoSaleDe: { codigo: string | null; cantidadId: string | null; divisor: string } | null
  /** Texto ya normalizado: minúsculas, sin acentos, con la forma pegada. */
  textoBusqueda: string
  precioLista: string
  precioEfectivo: string
  /**
   * De cuántas unidades es el precio. `null` es por unidad.
   *
   * La tornillería no se vende de a una: el precio del mostrador es por 10.
   */
  unidadesPorPrecio: number | null
  /** El mismo artículo a otras cantidades: por 100, por caja, por kilo. */
  otrosPrecios: OtroPrecio[]
  stock: number
  /** Desde cuántas unidades hay que volver a pedirlo. */
  stockMinimo: number
  /** `false` en lo que se vende a granel o no se cuenta. */
  controlaStock: boolean
  activo: boolean
  grupo: string | null
  /** El código del proveedor principal: el que se le canta al pedirlo. */
  codigoDelProveedor: string | null
  /** Cuánto se vende. Desempata el orden cuando dos aciertan igual. */
  popularidad: number
}

/**
 * El mismo artículo a otra cantidad: la caja de 200, la bolsa de 100, el kilo.
 *
 * La planilla los escribe como renglones aparte y la lista salía con la misma
 * arandela tres veces. Es un solo artículo: el precio de siempre va a la
 * vista y estos se consultan al pasar el mouse.
 */
export interface OtroPrecio {
  id: string
  /** Cuánto cubre el precio: 100 unidades, 1 kilo, medio kilo. */
  cantidad: number
  /** Si se cuenta o se pesa. */
  unidad: 'UN' | 'KG'
  /** Cómo se llama en el mostrador, si tiene nombre: "caja". */
  presentacion: string | null
  /** Un dato al pasar, como "≈ 1.800 u" en el kilo de arandelas. */
  nota: string | null
  precioLista: string
  precioEfectivo: string
  /** Null cuando quien mira no ve costos, o cuando la planilla no lo trae. */
  costo: string | null
}

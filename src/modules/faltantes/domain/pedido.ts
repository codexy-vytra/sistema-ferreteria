/**
 * El texto del pedido, listo para pegarle al proveedor.
 *
 * Es lo que hoy se escribe a mano en el WhatsApp del proveedor leyendo la
 * hoja de faltantes. Un renglón por artículo, con la cantidad adelante.
 *
 * Los campos van separados por **tabulación** y no por espacios: pegado en
 * una planilla cae en columnas, y pegado en un chat se ve como una lista
 * alineada. Con espacios no pasa ninguna de las dos cosas.
 */

/** Lo que hace falta de un renglón para poder pedirlo. */
export interface RenglonDelPedido {
  cantidad: string
  descripcion: string
  /** Los códigos con los que el PROVEEDOR identifica el artículo. */
  codigosProveedor: string[]
  marca: string | null
}

/** Separa los campos de un renglón. */
const TAB = '\t'

function sinAcentosNiMayusculas(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/**
 * La descripción completa de un artículo para el pedido.
 *
 * La marca se agrega solo si no está ya en el nombre. La mitad de los nombres
 * de la lista la traen adentro —"ANAFE GAS BUTANO VALIJA brogas"— y
 * repetirla haría que el proveedor lea "brogas BROGAS".
 */
export function descripcionParaPedido(renglon: RenglonDelPedido): string {
  const { descripcion, marca } = renglon
  if (!marca) return descripcion

  const yaEsta = sinAcentosNiMayusculas(descripcion).includes(sinAcentosNiMayusculas(marca))
  return yaEsta ? descripcion : `${descripcion} ${marca}`
}

/**
 * Arma el pedido entero: un renglón por artículo.
 *
 * Los códigos que van son los del proveedor, nunca el interno de la
 * ferretería: al proveedor no le dice nada que para nosotros sea el 3146.
 * Cuando hay más de uno van los dos, porque muchas veces uno es el viejo y
 * el otro el nuevo, y no sabemos cuál usa hoy.
 */
export function armarTextoDelPedido(renglones: readonly RenglonDelPedido[]): string {
  return renglones
    .map((r) => {
      const campos = [r.cantidad, descripcionParaPedido(r)]
      if (r.codigosProveedor.length > 0) campos.push(r.codigosProveedor.join(' / '))
      return campos.join(TAB)
    })
    .join('\n')
}

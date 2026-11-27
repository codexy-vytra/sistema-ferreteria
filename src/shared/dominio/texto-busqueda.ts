/**
 * Normalización de texto para la búsqueda.
 *
 * Esta es la pieza que hace que el vendedor encuentre el producto al primer
 * intento. La regla que no se puede romper: la MISMA función normaliza lo que
 * se indexa y lo que se consulta. Si se desincronizan, la búsqueda falla de
 * formas difíciles de reproducir.
 */

/**
 * Pasa un texto a su forma canónica de búsqueda.
 *
 * - Minúsculas y sin acentos, para que "cañería" encuentre "caneria".
 * - **Conserva `/`, `.` y `"`**: en ferretería las medidas SON el dato. Un caño
 *   de 1/2 no es lo mismo que uno de 12, y `3/4"` tiene que seguir siendo
 *   buscable como tal.
 * - El resto de la puntuación se vuelve espacio, y los espacios se colapsan.
 */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // saca los diacríticos; la ñ queda como n
    .toLowerCase()
    .replace(/[^a-z0-9/."]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * Versión sin ningún espacio del texto normalizado.
 *
 * Existe por un problema concreto de la planilla de la ferretería: muchos
 * nombres traen espacios metidos adentro de las palabras —"AN AFE" por "ANAFE",
 * "B ULONERIA" por "BULONERIA", "SOP LETES" por "SOPLETES"—, y el mismo
 * producto aparece escrito de las dos formas en distintas filas.
 *
 * Indexando también la forma sin espacios, buscar "anafe" encuentra "AN AFE" y
 * buscar "bulonería" encuentra "B ULONERIA", sin tener que corregir los nombres
 * originales (que son los que el dueño reconoce al leerlos).
 */
export function sinEspacios(textoNormalizado: string): string {
  return textoNormalizado.replace(/ /g, '')
}

/**
 * Arma el texto que se guarda en `Producto.textoBusqueda` y alimenta tanto el
 * índice del cliente como el índice trigram del servidor.
 *
 * Incluye el nombre, el código y el grupo al que pertenece el artículo en la
 * lista, más las formas sin espacios cuando aportan algo distinto.
 */
export function construirTextoBusqueda(partes: {
  nombre: string
  codigoInterno?: string
  grupo?: string | null
  /**
   * Los códigos del proveedor y la marca, que se sacaron del nombre para que
   * la lista se lea limpia pero tienen que seguir encontrándose.
   *
   * Es el caso de todos los días: el cliente llega con el código que le pasó
   * el proveedor, o pide "una mecha Bosch". Si eso salió del nombre y no
   * entra por acá, deja de encontrarse.
   */
  extras?: readonly (string | null | undefined)[]
}): string {
  const fragmentos: string[] = []

  const agregar = (valor: string | null | undefined) => {
    if (!valor) return
    const normalizado = normalizarTexto(valor)
    if (!normalizado) return
    fragmentos.push(normalizado)

    // La forma pegada solo suma si el texto tenía espacios.
    const pegado = sinEspacios(normalizado)
    if (pegado !== normalizado) fragmentos.push(pegado)
  }

  agregar(partes.nombre)
  agregar(partes.codigoInterno)
  agregar(partes.grupo)
  for (const extra of partes.extras ?? []) agregar(extra)

  // Sin duplicados: un nombre corto puede repetir el grupo y no aporta.
  return [...new Set(fragmentos)].join(' ')
}

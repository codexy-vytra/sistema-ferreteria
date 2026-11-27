/**
 * De quién es cada código que la planilla dejó pegado al nombre.
 *
 * Los códigos están anotados sueltos, sin decir a qué proveedor pertenecen:
 * "CUERITO DE 3/4 COMP. 412013". El mismo número de seis cifras es de un
 * proveedor o de otro según de qué sea el artículo, y eso no está escrito en
 * ningún lado: es conocimiento del mostrador.
 *
 * Saber de quién es cada código es lo que permite armar el pedido: al llamar
 * a Valle hay que cantarle los códigos de Valle, no los de Nico.
 *
 * Las reglas son las que dictó el dueño. Son probabilísticas —él mismo dice
 * "probablemente"— así que cada una pide **dos señales que coincidan**: la
 * forma del código y de qué es el artículo. Una sola no alcanza, porque un
 * número de seis cifras suelto no dice nada.
 */

export interface PistasDelArticulo {
  /** El rubro que anotó la planilla: SANITARIOS, ELECTRICIDAD. */
  nicho: string | null
  /** A quién se le compra: el primero de la columna. */
  proveedorPrincipal: string | null
}

/** Un código de seis cifras: la forma más común de la lista. */
const SEIS_CIFRAS = /^\d{6}$/

/** Letras y después números, seis caracteres: GHE230, NEI312, ALI104. */
const SEIS_ALFANUMERICO = /^(?=.{6}$)[A-Z]{2,4}\d{2,4}$/i

/** Los códigos de Emtop llevan su prefijo adelante. */
const DE_EMTOP = /^ET-[A-Z0-9]{4,}$/i

function nombreEmpiezaCon(nombre: string | null, prefijo: string): boolean {
  return (nombre ?? '').toUpperCase().startsWith(prefijo)
}

function esNicho(nicho: string | null, cual: string): boolean {
  return (nicho ?? '').toUpperCase().includes(cual)
}

/**
 * A qué proveedor pertenece un código, o `null` si no se sabe.
 *
 * Devolver `null` es una respuesta válida y la más común: de los 2.100
 * artículos con código, la mayoría no entra en ninguna regla. Inventarle un
 * dueño a un código sería peor que dejarlo sin dueño, porque terminaría
 * cantándosele al proveedor equivocado.
 */
export function duenoDelCodigo(codigo: string, pistas: PistasDelArticulo): string | null {
  const { nicho, proveedorPrincipal } = pistas

  // Emtop es una marca y a la vez el proveedor: sus códigos se reconocen
  // solos por el prefijo, así que no hace falta mirar nada más. Se le compra
  // a través de Distriplus, y los dos nombres aparecen en la columna.
  if (DE_EMTOP.test(codigo)) return 'EMTOP'

  // Sanitarios con seis cifras: es de Valle. Vale aunque a ese artículo se le
  // compre a otro, porque el código con el que está anotado es el de Valle.
  if (SEIS_CIFRAS.test(codigo) && esNicho(nicho, 'SANITARIO')) return 'VALLE'

  // Materiales eléctricos con seis cifras: es de Nico.
  if (SEIS_CIFRAS.test(codigo) && esNicho(nicho, 'ELECTRICIDAD')) return 'NICO'

  // Lucas vende de todo, así que acá no hay rubro que ayude: lo que decide es
  // que se le compre a Lucas y que el código tenga la forma de los de Lucas.
  if (SEIS_ALFANUMERICO.test(codigo) && nombreEmpiezaCon(proveedorPrincipal, 'LUCAS')) {
    return 'LUCAS'
  }

  return null
}

/**
 * Reparte los códigos de un artículo entre sus dueños.
 *
 * Un artículo puede traer dos códigos de proveedores distintos, así que se
 * devuelve una lista y no uno solo.
 */
export function repartirCodigos(
  codigos: readonly string[],
  pistas: PistasDelArticulo,
): { codigo: string; proveedor: string | null }[] {
  return codigos.map((codigo) => ({ codigo, proveedor: duenoDelCodigo(codigo, pistas) }))
}

/**
 * El código que se muestra primero: el del proveedor al que se le compra.
 *
 * Si ninguno es de él, se muestra el primero que haya. Un código a la vista
 * sirve igual —alguien lo reconoce— y esconderlo por no saber de quién es
 * sería perder el dato.
 */
export function codigoParaMostrar(
  codigos: readonly string[],
  pistas: PistasDelArticulo,
): string | null {
  if (codigos.length === 0) return null

  const principal = (pistas.proveedorPrincipal ?? '').toUpperCase()
  const delPrincipal = repartirCodigos(codigos, pistas).find(
    (c) => c.proveedor !== null && principal.startsWith(c.proveedor),
  )

  return delPrincipal?.codigo ?? codigos[0] ?? null
}

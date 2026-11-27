import { normalizarCantidad } from '@/shared/dominio/cantidad'
import { sePuedePasarA, type AnotarFaltante, type EstadoFaltante } from '@/modules/faltantes/contratos'
import type { RepoFaltantes } from './puertos'

/**
 * Los casos de uso de la lista de faltantes.
 *
 * Son cortos a propósito: lo que tiene chicha es el repositorio —sumar la
 * cantidad del renglón que ya existía, en una sola sentencia— y el dominio
 * —qué estados se pueden encadenar—. Acá se orquesta y se valida lo que no
 * puede validar un esquema.
 */

export class FaltanteInexistenteError extends Error {
  constructor(id: string) {
    super(`No existe el faltante ${id}`)
    this.name = 'FaltanteInexistenteError'
  }
}

export class TransicionInvalidaError extends Error {
  constructor(desde: EstadoFaltante, hasta: EstadoFaltante) {
    super(`Un faltante ${desde.toLowerCase()} no puede pasar a ${hasta.toLowerCase()}`)
    this.name = 'TransicionInvalidaError'
  }
}

export class CantidadInvalidaError extends Error {
  constructor() {
    super('La cantidad tiene que ser mayor que cero')
    this.name = 'CantidadInvalidaError'
  }
}

export async function anotarFaltante(
  datos: AnotarFaltante,
  usuarioId: string,
  deps: { repo: RepoFaltantes },
): Promise<void> {
  const cantidad = normalizarCantidad(datos.cantidad)
  if (cantidad === 0) throw new CantidadInvalidaError()

  await deps.repo.anotar({ ...datos, cantidad }, usuarioId)
}

/**
 * Cambia el estado de un faltante.
 *
 * Se lee el estado actual y se verifica que la transición exista, en vez de
 * escribir lo que llegue: el estado viaja desde el navegador y nada impide
 * que llegue uno que no corresponde.
 */
export async function cambiarEstadoFaltante(
  id: string,
  estado: EstadoFaltante,
  deps: { repo: RepoFaltantes },
): Promise<void> {
  const actual = await deps.repo.estadoDe(id)
  if (actual === null) throw new FaltanteInexistenteError(id)
  if (actual === estado) return
  if (!sePuedePasarA(actual, estado)) throw new TransicionInvalidaError(actual, estado)

  await deps.repo.cambiarEstado(id, estado)
}

export async function cambiarCantidadFaltante(
  id: string,
  cantidad: number,
  deps: { repo: RepoFaltantes },
): Promise<void> {
  const normalizada = normalizarCantidad(cantidad)
  if (normalizada === 0) throw new CantidadInvalidaError()
  if ((await deps.repo.estadoDe(id)) === null) throw new FaltanteInexistenteError(id)

  await deps.repo.cambiarCantidad(id, normalizada)
}

export async function borrarFaltante(id: string, deps: { repo: RepoFaltantes }): Promise<void> {
  if ((await deps.repo.estadoDe(id)) === null) throw new FaltanteInexistenteError(id)
  await deps.repo.borrar(id)
}

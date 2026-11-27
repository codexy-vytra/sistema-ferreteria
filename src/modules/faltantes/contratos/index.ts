import { z } from 'zod'
import { CANTIDAD_MAXIMA } from '@/shared/dominio/cantidad'
import { armarTextoDelPedido, descripcionParaPedido } from '../domain/pedido'
import {
  ESTADOS_FALTANTE,
  estadosPosiblesDesde,
  estaAbierto,
  etiquetaDeEstado,
  sePuedePasarA,
  type EstadoFaltante,
} from '../domain/estado'

/**
 * Contrato público de los faltantes: lo que hay que pedirle a cada proveedor.
 *
 * Todo pasa por Server Actions y no por rutas de API: anotar un faltante se
 * hace con conexión, igual que editar el catálogo. El día que haga falta
 * anotarlos sin internet, el criterio del proyecto pide moverlo a Route
 * Handler, y para eso están estos esquemas: validan igual de los dos lados.
 */

export {
  ESTADOS_FALTANTE,
  armarTextoDelPedido,
  descripcionParaPedido,
  estadosPosiblesDesde,
  estaAbierto,
  etiquetaDeEstado,
  sePuedePasarA,
}
export type { EstadoFaltante }

export const anotarFaltanteSchema = z.object({
  /** Código del catálogo. Nulo cuando lo que falta todavía no está cargado. */
  codigoInterno: z.string().trim().min(1).max(60).nullable(),
  /**
   * Lo que se escribe en la lista. Para un producto del catálogo se completa
   * con su nombre, pero se puede cambiar: a veces lo que falta es "el mismo
   * pero en 3/4".
   */
  descripcion: z.string().trim().min(2, 'Escribí qué es lo que falta').max(300),
  proveedorId: z.cuid().nullable(),
  cantidad: z
    .number()
    .positive('La cantidad tiene que ser mayor que cero')
    .max(CANTIDAD_MAXIMA)
    .multipleOf(0.001),
  notas: z.string().trim().max(300).nullable(),
})

export type AnotarFaltante = z.infer<typeof anotarFaltanteSchema>

/**
 * El id de un faltante es un UUID y no un cuid como en el resto del sistema.
 *
 * Lo genera Postgres, no el cliente de Prisma: los faltantes se insertan con
 * un `INSERT ... ON CONFLICT` escrito a mano, que es lo que hace que anotar
 * dos veces el mismo artículo sume la cantidad en una sola sentencia, y ahí
 * no hay cliente que complete nada.
 */
const idDeFaltante = z.uuid('Identificador inválido')

export const cambiarEstadoFaltanteSchema = z.object({
  id: idDeFaltante,
  estado: z.enum(ESTADOS_FALTANTE),
})

export const cambiarCantidadFaltanteSchema = z.object({
  id: idDeFaltante,
  cantidad: z.number().positive().max(CANTIDAD_MAXIMA).multipleOf(0.001),
})

export const borrarFaltanteSchema = z.object({ id: idDeFaltante })

/** Un renglón de la lista, como lo ve la pantalla. */
export interface FaltanteListado {
  id: string
  descripcion: string
  codigoInterno: string | null
  /** Cantidad como string: el número exacto lo decide la base, no el navegador. */
  cantidad: string
  estado: EstadoFaltante
  notas: string | null
  /**
   * Los códigos con los que el PROVEEDOR identifica el artículo.
   *
   * Son los que van en el pedido: el código interno de la ferretería no le
   * dice nada a nadie de afuera.
   */
  codigosProveedor: string[]
  /** La marca, para completar la descripción cuando el nombre no la trae. */
  marca: string | null
  anotadoPor: string | null
  /** ISO, en UTC. La pantalla lo pasa a la hora de Buenos Aires. */
  creadoEn: string
}

/** Los faltantes de un proveedor, que es como se mira la lista. */
export interface GrupoDeProveedor {
  proveedorId: string | null
  proveedor: string
  renglones: FaltanteListado[]
  /** Cuántos están por pedir. Es el número que importa al llamar al proveedor. */
  porPedir: number
}

export interface ProveedorElegible {
  id: string
  nombre: string
}

export type ResultadoFaltante = { ok: true } | { ok: false; error: string }

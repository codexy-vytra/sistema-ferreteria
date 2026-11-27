'use server'

import { revalidatePath } from 'next/cache'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import {
  anotarFaltanteSchema,
  borrarFaltanteSchema,
  cambiarCantidadFaltanteSchema,
  cambiarEstadoFaltanteSchema,
  type ResultadoFaltante,
} from '@/modules/faltantes/contratos'
import {
  anotarFaltante,
  borrarFaltante,
  cambiarCantidadFaltante,
  cambiarEstadoFaltante,
} from '@/modules/faltantes/application/gestionar-faltantes'
import { crearRepoFaltantes } from '@/modules/faltantes/infrastructure/faltantes.prisma.repo'
import {
  aplicarAumento,
  calcularAumento,
} from '@/modules/precios/application/aumentar-por-proveedor'
import { crearRepoAumento } from '@/modules/precios/infrastructure/aumento.prisma.repo'
import { crearRepoCostosDerivados } from '@/modules/precios/infrastructure/costos-derivados.prisma.repo'
import type { RespuestaAumento } from '@/modules/precios/ui/ModalAumento'
import { prisma } from '@/shared/db/prisma'

/**
 * Las acciones de la lista de faltantes.
 *
 * Son Server Actions porque nada de esto tiene que funcionar sin conexión: se
 * anota desde el mostrador, con el sistema abierto. El día que haga falta
 * anotar offline, el criterio del proyecto pide moverlo a Route Handler.
 *
 * **Cada una vuelve a verificar la sesión y el permiso.** Una Server Action es
 * un punto de entrada como cualquier otro: que el botón esté escondido en la
 * pantalla no impide que alguien la invoque igual, y el permiso de anotar no
 * es el mismo que el de decidir que algo ya se pidió.
 */

async function conPermiso(
  permiso: 'anotar_faltantes' | 'gestionar_faltantes',
): Promise<{ ok: true; usuarioId: string } | { ok: false; error: string }> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }
  if (!puede(sesion.rol, permiso)) {
    return { ok: false, error: 'Tu usuario no tiene permiso para esto.' }
  }
  return { ok: true, usuarioId: sesion.id }
}

/** Traduce lo que falló en algo que se entienda en el mostrador. */
function comoError(error: unknown): ResultadoFaltante {
  const mensaje = error instanceof Error ? error.message : 'No se pudo completar la operación'
  return { ok: false, error: mensaje }
}

export async function anotarParaPedir(datos: unknown): Promise<ResultadoFaltante> {
  const permiso = await conPermiso('anotar_faltantes')
  if (!permiso.ok) return permiso

  const validado = anotarFaltanteSchema.safeParse(datos)
  if (!validado.success) {
    return { ok: false, error: validado.error.issues[0]?.message ?? 'Revisá los datos' }
  }

  try {
    await anotarFaltante(validado.data, permiso.usuarioId, { repo: crearRepoFaltantes(prisma) })
    revalidatePath('/proveedores')
    return { ok: true }
  } catch (error) {
    return comoError(error)
  }
}

export async function cambiarEstado(datos: unknown): Promise<ResultadoFaltante> {
  const permiso = await conPermiso('gestionar_faltantes')
  if (!permiso.ok) return permiso

  const validado = cambiarEstadoFaltanteSchema.safeParse(datos)
  if (!validado.success) {
    return { ok: false, error: validado.error.issues[0]?.message ?? 'Estado inválido' }
  }

  try {
    await cambiarEstadoFaltante(validado.data.id, validado.data.estado, {
      repo: crearRepoFaltantes(prisma),
    })
    revalidatePath('/proveedores')
    return { ok: true }
  } catch (error) {
    return comoError(error)
  }
}

export async function cambiarCantidad(datos: unknown): Promise<ResultadoFaltante> {
  const permiso = await conPermiso('gestionar_faltantes')
  if (!permiso.ok) return permiso

  const validado = cambiarCantidadFaltanteSchema.safeParse(datos)
  if (!validado.success) {
    return { ok: false, error: validado.error.issues[0]?.message ?? 'Cantidad inválida' }
  }

  try {
    await cambiarCantidadFaltante(validado.data.id, validado.data.cantidad, {
      repo: crearRepoFaltantes(prisma),
    })
    revalidatePath('/proveedores')
    return { ok: true }
  } catch (error) {
    return comoError(error)
  }
}

export async function borrarDeLaLista(datos: unknown): Promise<ResultadoFaltante> {
  const permiso = await conPermiso('gestionar_faltantes')
  if (!permiso.ok) return permiso

  const validado = borrarFaltanteSchema.safeParse(datos)
  if (!validado.success) {
    return { ok: false, error: validado.error.issues[0]?.message ?? 'Identificador inválido' }
  }

  try {
    await borrarFaltante(validado.data.id, { repo: crearRepoFaltantes(prisma) })
    revalidatePath('/proveedores')
    return { ok: true }
  } catch (error) {
    return comoError(error)
  }
}

/**
 * Calcula el aumento de un proveedor sin escribir nada.
 *
 * Existe aparte de `cargarAumento` para que la pantalla pueda mostrar qué va
 * a pasar antes de que pase. Las dos usan la misma cuenta, así que lo que se
 * ve es lo que se aplica.
 */
export async function calcularAumentoDeProveedor(datos: {
  proveedorId: string
  porcentaje: string
}): Promise<RespuestaAumento> {
  return conPermisoDeAumentar(async () => {
    const { vista } = await calcularAumento(
      datos.proveedorId,
      datos.porcentaje,
      crearRepoAumento(prisma),
    )
    return { ok: true, vista }
  })
}

/** Aplica el aumento. Deja un renglón en el historial por cada artículo. */
export async function cargarAumento(datos: {
  proveedorId: string
  porcentaje: string
}): Promise<RespuestaAumento> {
  return conPermisoDeAumentar(async (usuarioId) => {
    const vista = await aplicarAumento(
      datos.proveedorId,
      datos.porcentaje,
      usuarioId,
      crearRepoAumento(prisma),
      crearRepoCostosDerivados(prisma),
    )
    revalidatePath('/')
    return { ok: true, vista }
  })
}

/**
 * El permiso y el manejo de errores, que son iguales en las dos.
 *
 * Cargar un aumento es editar precios: el mismo permiso que el lápiz de la
 * lista, porque es lo mismo hecho de a mil.
 */
async function conPermisoDeAumentar(
  que: (usuarioId: string) => Promise<RespuestaAumento>,
): Promise<RespuestaAumento> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }
  if (!puede(sesion.rol, 'editar_precios')) {
    return { ok: false, error: 'Tu usuario no tiene permiso para cambiar precios.' }
  }

  try {
    return await que(sesion.id)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'No se pudo cargar el aumento',
    }
  }
}

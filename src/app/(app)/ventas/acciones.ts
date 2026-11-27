'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import { MEDIOS_PAGO } from '@/modules/ventas/contratos'
import { cambiarMedioDePago } from '@/modules/ventas/application/listar-ventas'
import { crearRepoRegistro } from '@/modules/ventas/infrastructure/registro.prisma.repo'
import type { RenglonDeVenta } from '@/modules/ventas/domain/registro'
import { prisma } from '@/shared/db/prisma'

const correccionSchema = z.object({
  ventaId: z.string().trim().min(1).max(60),
  medio: z.enum(MEDIOS_PAGO),
})

/**
 * Corrige con qué se pagó una venta ya cerrada.
 *
 * Pide el mismo permiso que anular una venta: las dos tocan algo que ya pasó
 * por la caja. Y se verifica acá y no en la pantalla, porque esconder el
 * lápiz no impide invocar la acción.
 */
export async function corregirMedioDePago(
  datos: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'anular_ventas')) {
    return { ok: false, error: 'Tu usuario no tiene permiso para corregir una venta.' }
  }

  const validado = correccionSchema.safeParse(datos)
  if (!validado.success) {
    return { ok: false, error: validado.error.issues[0]?.message ?? 'Revisá los datos' }
  }

  try {
    await cambiarMedioDePago(validado.data.ventaId, validado.data.medio, {
      repo: crearRepoRegistro(prisma),
    })
    revalidatePath('/ventas')
    return { ok: true }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo corregir la venta'
    return { ok: false, error: mensaje }
  }
}

/**
 * Los renglones de una venta, para abrir el detalle.
 *
 * Se piden al hacer clic y no junto con el registro: quinientas ventas de
 * tres renglones son mil quinientas filas que casi nunca se miran.
 */
export async function renglonesDeLaVenta(
  ventaId: unknown,
): Promise<{ ok: true; renglones: RenglonDeVenta[] } | { ok: false; error: string }> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'ver_reportes')) {
    return { ok: false, error: 'Tu usuario no tiene permiso para ver las ventas.' }
  }

  const id = z.string().trim().min(1).max(60).safeParse(ventaId)
  if (!id.success) return { ok: false, error: 'Venta inválida' }

  const renglones = await crearRepoRegistro(prisma).renglones(id.data)
  return { ok: true, renglones }
}

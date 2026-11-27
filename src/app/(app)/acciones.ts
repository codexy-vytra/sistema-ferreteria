'use server'

import { revalidatePath } from 'next/cache'
import { puede } from '@/modules/auth/domain/permisos'
import { sesionActual } from '@/modules/auth/infrastructure/sesion-servidor'
import {
  edicionProductoSchema,
  renombreSubcategoriaSchema,
  renombreSubdivisionSchema,
  movimientoDeCategoriaSchema,
  organizacionSchema,
  type ResultadoEdicion,
  type ResultadoOrganizar,
  type ResultadoRenombre,
} from '@/modules/catalogo/contratos'
import { editarProducto } from '@/modules/catalogo/application/editar-producto'
import { renombrarSubcategoria } from '@/modules/catalogo/application/renombrar-subcategoria'
import { renombrarSubdivision } from '@/modules/catalogo/application/renombrar-subdivision'
import { organizarLista } from '@/modules/catalogo/application/organizar-lista'
import { moverCategoria } from '@/modules/catalogo/application/mover-categoria'
import { crearRepoEdicion } from '@/modules/catalogo/infrastructure/edicion.prisma.repo'
import { crearRepoSubcategorias } from '@/modules/catalogo/infrastructure/subcategorias.prisma.repo'
import { crearRepoSubdivisiones } from '@/modules/catalogo/infrastructure/subdivisiones.prisma.repo'
import { crearRepoOrganizacion } from '@/modules/catalogo/infrastructure/organizacion.prisma.repo'
import { crearRepoOrden } from '@/modules/catalogo/infrastructure/orden.prisma.repo'
import { crearRepoPrecios } from '@/modules/precios/infrastructure/precios.prisma.repo'
import { crearRepoFormulas } from '@/modules/precios/infrastructure/formulas.prisma.repo'
import {
  guardarFormula,
  listarFormulas,
  type FormulaListada,
  type ResultadoFormula,
} from '@/modules/precios/application/formulas-de-proveedores'
import { calcularEfectivo } from '@/modules/precios/domain/calculadora'
import {
  cambiarCostoDeLaCaja,
  propagarCostos,
  type CambioPorLaMedidaCerrada,
} from '@/modules/precios/application/costos-derivados'
import { crearRepoCostosDerivados } from '@/modules/precios/infrastructure/costos-derivados.prisma.repo'
import { Dinero } from '@/shared/dominio/dinero'
import { prisma } from '@/shared/db/prisma'

/**
 * Guarda los cambios de un producto.
 *
 * Es una Server Action y no una ruta de API porque nunca tiene que funcionar
 * desde el Service Worker ni desde la cola offline: editar el catálogo se hace
 * con conexión, igual que importar una lista.
 *
 * La autorización se verifica ACÁ. Una Server Action es un punto de entrada
 * como cualquier otro: que el botón esté escondido en la pantalla no impide
 * que alguien la invoque igual.
 */
export async function guardarProducto(datos: unknown): Promise<ResultadoEdicion> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'editar_precios')) {
    return {
      ok: false,
      error: 'Tu usuario no tiene permiso para modificar productos.',
    }
  }

  const validado = edicionProductoSchema.safeParse(datos)
  if (!validado.success) {
    return {
      ok: false,
      error: validado.error.issues[0]?.message ?? 'Revisá los datos',
    }
  }

  const regla = await crearRepoPrecios(prisma).reglaVigente()
  if (!regla) {
    return {
      ok: false,
      error: 'No hay una regla de precios activa. Avisá al administrador.',
    }
  }

  try {
    const { productoId, producto } = await editarProducto(validado.data, sesion.id, {
      repo: crearRepoEdicion(prisma),
      calcularEfectivo: (lista) => calcularEfectivo(lista, regla.parametros).precioEfectivo,
    })

    // Los costos que salen de la medida cerrada. Si se cambió el de la caja,
    // el artículo por 10 se recalcula con ella; si este artículo es el rollo
    // o la bolsa de otros, ellos se recalculan con él.
    const repoCostos = { repo: crearRepoCostosDerivados(prisma) }
    const derivados: CambioPorLaMedidaCerrada[] = []
    let caja = null
    if (validado.data.costoDeLaCaja !== null) {
      const resultado = await cambiarCostoDeLaCaja(
        productoId,
        Dinero.desde(validado.data.costoDeLaCaja),
        sesion.id,
        repoCostos,
      )
      if (resultado) {
        caja = {
          id: resultado.caja.id,
          costo: resultado.caja.costo?.aStringCosto() ?? '0',
          precioLista: resultado.caja.precioLista.aString(),
          precioEfectivo: resultado.caja.precioEfectivo.aString(),
        }
        derivados.push(...resultado.derivados)
      }
    }
    derivados.push(
      ...(await propagarCostos({ productos: [productoId], cantidades: [] }, sesion.id, repoCostos)),
    )

    // Si el que se recalculó es este mismo --el tornillo que sale de su
    // caja--, lo que vuelve a la lista es lo recalculado, no lo del formulario.
    const propio = derivados.find((d) => d.id === productoId)
    const ahora = new Date().toISOString()
    const productoFinal = propio
      ? {
          ...producto,
          costo: propio.costoNuevo,
          precioLista: propio.precioListaNuevo,
          precioEfectivo: propio.precioEfectivoNuevo,
          precioActualizadoEn: ahora,
        }
      : producto

    revalidatePath('/')
    return {
      ok: true,
      precioEfectivo: productoFinal.precioEfectivo,
      producto: productoFinal,
      caja,
      derivados: derivados
        .filter((d) => d.id !== productoId)
        .map((d) => ({
          codigoInterno: d.codigoInterno,
          costo: d.costoNuevo,
          precioLista: d.precioListaNuevo,
          precioEfectivo: d.precioEfectivoNuevo,
          precioActualizadoEn: ahora,
        })),
    }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo guardar'
    return { ok: false, error: mensaje }
  }
}

/**
 * Renombra una sección de la lista.
 *
 * Toca todos los artículos de la sección a la vez. La autorización se vuelve
 * a verificar acá, como en cualquier Server Action: esconder el lápiz en la
 * pantalla no impide que alguien la invoque igual.
 */
export async function renombrarSeccion(datos: unknown): Promise<ResultadoRenombre> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'editar_precios')) {
    return {
      ok: false,
      error: 'Tu usuario no tiene permiso para modificar el catálogo.',
    }
  }

  const validado = renombreSubcategoriaSchema.safeParse(datos)
  if (!validado.success) {
    return {
      ok: false,
      error: validado.error.issues[0]?.message ?? 'Revisá los datos',
    }
  }

  try {
    const { afectados, nueva } = await renombrarSubcategoria(validado.data, {
      repo: crearRepoSubcategorias(prisma),
    })
    revalidatePath('/')
    return { ok: true, afectados, nueva }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo renombrar la sección'
    return { ok: false, error: mensaje }
  }
}

/**
 * Cambia el nombre de una subsección de la lista.
 *
 * El permiso que pide es el mismo que para renombrar una sección: quien puede
 * tocar el catálogo puede tocar sus títulos. Y se verifica acá y no en la
 * pantalla, porque esconder el lápiz no impide invocar la acción.
 */
export async function renombrarSubseccion(datos: unknown): Promise<ResultadoRenombre> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'editar_precios')) {
    return {
      ok: false,
      error: 'Tu usuario no tiene permiso para modificar el catálogo.',
    }
  }

  const validado = renombreSubdivisionSchema.safeParse(datos)
  if (!validado.success) {
    return {
      ok: false,
      error: validado.error.issues[0]?.message ?? 'Revisá los datos',
    }
  }

  try {
    const { afectados, nueva } = await renombrarSubdivision(validado.data, {
      repo: crearRepoSubdivisiones(prisma),
    })
    revalidatePath('/')
    return { ok: true, afectados, nueva }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo renombrar la subsección'
    return { ok: false, error: mensaje }
  }
}

/**
 * Acomoda artículos en la lista: les cambia la categoría y la subcategoría.
 *
 * Una sola acción para crear una categoría, mover artículos a otra, sacarlos
 * de la que tenían y correr dónde empieza una. El alcance viene del pedido y
 * puede tocar cientos de artículos, así que pide el mismo permiso que
 * cualquier otra escritura del catálogo, y se verifica acá: esconder el
 * botón no impide invocar la acción.
 */
export async function acomodarEnLaLista(datos: unknown): Promise<ResultadoOrganizar> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'editar_precios')) {
    return {
      ok: false,
      error: 'Tu usuario no tiene permiso para modificar el catálogo.',
    }
  }

  const validado = organizacionSchema.safeParse(datos)
  if (!validado.success) {
    return {
      ok: false,
      error: validado.error.issues[0]?.message ?? 'Revisá los datos',
    }
  }

  try {
    const afectados = await organizarLista(validado.data, {
      repo: crearRepoOrganizacion(prisma),
    })
    revalidatePath('/')
    return { ok: true, afectados }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo acomodar'
    return { ok: false, error: mensaje }
  }
}

/**
 * Corre una categoría a otro lugar de la lista.
 *
 * Mueve el `orden` de sus artículos, nunca el código: el código es la
 * identidad y lo usan la búsqueda, el carrito y cada venta vieja.
 */
export async function moverCategoriaDeLugar(datos: unknown): Promise<ResultadoOrganizar> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'editar_precios')) {
    return {
      ok: false,
      error: 'Tu usuario no tiene permiso para modificar el catálogo.',
    }
  }

  const validado = movimientoDeCategoriaSchema.safeParse(datos)
  if (!validado.success) {
    return {
      ok: false,
      error: validado.error.issues[0]?.message ?? 'Revisá los datos',
    }
  }

  try {
    const afectados = await moverCategoria(validado.data.categoria, validado.data.antesDe, {
      repo: crearRepoOrden(prisma),
    })
    revalidatePath('/')
    return { ok: true, afectados }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo mover la categoría'
    return { ok: false, error: mensaje }
  }
}

/**
 * El resumen de las fórmulas de todos los proveedores.
 *
 * Se pide al abrir el modal y no con la página: son novecientos proveedores
 * y esta pantalla se abre de vez en cuando, mientras que la lista de precios
 * se abre todo el día y lo que tarde en cargar se paga con un cliente
 * esperando del otro lado del mostrador.
 */
export async function verFormulas(): Promise<FormulaListada[]> {
  const sesion = await sesionActual()
  if (!sesion || !puede(sesion.rol, 'editar_precios')) return []
  return listarFormulas(crearRepoFormulas(prisma))
}

/** Cambia la fórmula de un proveedor. No recalcula ningún precio. */
export async function guardarFormulaDeProveedor(datos: {
  proveedorId: string
  descuentoPct: string | null
  ivaPct: string | null
}): Promise<ResultadoFormula> {
  const sesion = await sesionActual()
  if (!sesion) return { ok: false, error: 'Se cerró la sesión. Volvé a entrar.' }

  if (!puede(sesion.rol, 'editar_precios')) {
    return {
      ok: false,
      error: 'Tu usuario no tiene permiso para cambiar fórmulas.',
    }
  }

  const resultado = await guardarFormula(crearRepoFormulas(prisma), datos)
  if (resultado.ok) revalidatePath('/proveedores')
  return resultado
}

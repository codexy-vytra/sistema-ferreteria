import { normalizarTexto, sinEspacios } from '@/shared/dominio/texto-busqueda'
import type { ArticuloBuscable } from './articulo'
import type { MotivoCoincidencia, ResultadoBusqueda } from './motor.puerto'

/**
 * Cómo se ordenan los resultados.
 *
 * El criterio sale de cómo se busca de verdad en un mostrador: el vendedor
 * tipea un pedazo del código o las primeras letras del nombre, y espera que lo
 * primero de la lista sea lo que buscaba. Si tiene que leer cinco renglones
 * para encontrarlo, la búsqueda no sirve.
 *
 * El orden es por "qué tan directo fue el acierto" y, a igualdad, por lo que
 * más se vende. Esto último parece menor y es lo que más acierta: en una
 * ferretería, el tornillo que alguien busca suele ser el que más sale.
 */

const PESO_MOTIVO: Record<MotivoCoincidencia, number> = {
  codigo_exacto: 0,
  codigo_parcial: 1,
  nombre_desde_el_principio: 2,
  nombre_parcial: 3,
  aproximado: 4,
}

/**
 * Determina por qué un producto coincide con la consulta.
 *
 * Importa que mire el nombre y no el texto indexado: el texto indexado incluye
 * el grupo y las formas pegadas, y un producto cuyo *grupo* empieza con lo
 * tipeado no es un acierto tan bueno como uno cuyo *nombre* empieza así.
 */
export function clasificarCoincidencia(
  producto: ArticuloBuscable,
  consultaNormalizada: string,
): MotivoCoincidencia {
  const codigo = producto.codigoInterno.toLowerCase()
  if (codigo === consultaNormalizada) return 'codigo_exacto'
  if (codigo.startsWith(consultaNormalizada)) return 'codigo_parcial'

  const nombre = normalizarTexto(producto.nombre)
  const palabras = consultaNormalizada.split(' ').filter(Boolean)

  if (palabras.length > 0) {
    // "Desde el principio" es que cada palabra tipeada arranque alguna palabra
    // del nombre: con "caño 1/2" entra "CAÑO PVC 1/2", pero no algo que apenas
    // menciona 1/2 en el medio de una descripción.
    const palabrasNombre = nombre.split(' ')
    const todasArrancanAlgo = palabras.every((p) =>
      palabrasNombre.some((pn) => pn.startsWith(p)),
    )
    if (todasArrancanAlgo) return 'nombre_desde_el_principio'

    const pegado = sinEspacios(nombre)
    const todasAparecen = palabras.every((p) => nombre.includes(p) || pegado.includes(p))
    if (todasAparecen) return 'nombre_parcial'
  }

  return 'aproximado'
}

/**
 * Ordena los resultados y corta al límite pedido.
 *
 * Los productos dados de baja siempre van al final: siguen siendo consultables
 * —alguien pregunta por algo que ya no se vende— pero nunca deberían tapar a
 * uno que sí está a la venta.
 */
export function ordenarResultados(
  resultados: readonly ResultadoBusqueda[],
  limite: number,
): ResultadoBusqueda[] {
  return [...resultados]
    .sort((a, b) => {
      if (a.producto.activo !== b.producto.activo) return a.producto.activo ? -1 : 1

      const porMotivo = PESO_MOTIVO[a.motivo] - PESO_MOTIVO[b.motivo]
      if (porMotivo !== 0) return porMotivo

      const porPopularidad = b.producto.popularidad - a.producto.popularidad
      if (porPopularidad !== 0) return porPopularidad

      if (b.score !== a.score) return b.score - a.score

      // Último desempate por código, para que el orden sea estable: sin esto,
      // dos búsquedas iguales podrían devolver los mismos productos en distinto
      // orden, y el vendedor que repite una búsqueda vería la lista moverse.
      return a.producto.codigoInterno.localeCompare(b.producto.codigoInterno, 'es')
    })
    .slice(0, limite)
}

/**
 * El nombre con todo lo que hace falta para reconocer el artículo.
 *
 * La lista de papel escribía una sola línea por producto —"DISCO DE 4 1/2
 * (multip) p/ METAL, MARMOL, ACERO INOX"— y ahí adentro estaba todo: qué es,
 * de qué medida y de qué marca. Al separarlo en columnas se gana en poder
 * ordenar y buscar, pero se pierde la línea que se lee de un vistazo.
 *
 * Esto la rearma. La medida y la marca siguen teniendo su dato propio —el
 * buscador y los informes los necesitan sueltos— y acá se vuelven a pegar
 * solo para mostrar.
 *
 * Lo que ya está en el nombre no se repite: "CAÑO PVC 1/2" con medida "1/2"
 * no se convierte en "CAÑO PVC 1/2 1/2".
 */

import { normalizarTexto, sinEspacios } from './texto-busqueda'

/** Si el nombre ya dice eso, comparando sin acentos, espacios ni mayúsculas. */
function yaLoDice(nombre: string, parte: string): boolean {
  const n = sinEspacios(normalizarTexto(nombre))
  const p = sinEspacios(normalizarTexto(parte))
  return p === '' || n.includes(p)
}

/**
 * El nombre, la medida y la marca en una sola línea.
 *
 * En ese orden porque es el de la lista de papel y el de cómo se pide en el
 * mostrador: primero qué es, después de qué tamaño, y la marca al final, que
 * es lo que menos se usa para encontrarlo.
 */
export function nombreCompleto(
  nombre: string,
  medida: string | null,
  marca: string | null,
): string {
  const partes = [nombre.trim()]

  for (const parte of [medida, marca]) {
    const limpio = (parte ?? '').trim()
    if (limpio === '' || yaLoDice(partes.join(' '), limpio)) continue
    partes.push(limpio)
  }

  return partes.join(' ').replace(/\s+/g, ' ').trim()
}

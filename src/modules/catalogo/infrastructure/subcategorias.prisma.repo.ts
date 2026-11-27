import type { PrismaClient } from '@prisma-cliente'
import type { RepoSubcategorias } from '../application/renombrar-subcategoria'

export function crearRepoSubcategorias(prisma: PrismaClient): RepoSubcategorias {
  return {
    contar: (subcategoria) => prisma.producto.count({ where: { subcategoria } }),

    async renombrar(anterior, nueva) {
      // `updateMany` es UNA sentencia. Una sección puede tener cientos de
      // artículos y el trigger de `rev` versiona cada fila: hacerlo de a uno
      // se pasaría del tiempo de la transacción, igual que pasó con el
      // recálculo de precios.
      const { count } = await prisma.producto.updateMany({
        where: { subcategoria: anterior },
        data: { subcategoria: nueva },
      })
      return count
    },
  }
}

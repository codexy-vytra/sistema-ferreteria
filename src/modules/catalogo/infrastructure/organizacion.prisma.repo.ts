import type { PrismaClient } from '@prisma-cliente'
import type { RepoOrganizacion } from '../application/organizar-lista'

export function crearRepoOrganizacion(prisma: PrismaClient): RepoOrganizacion {
  return {
    async deLaSeccion(codigoInterno) {
      const elegido = await prisma.producto.findUnique({
        where: { codigoInterno },
        select: { subcategoria: true },
      })
      if (!elegido) return []

      return prisma.producto.findMany({
        where: { eliminadoEn: null, subcategoria: elegido.subcategoria },
        select: { id: true, codigoInterno: true, subcategoria: true, subdivision: true },
        orderBy: { orden: 'asc' },
      })
    },

    async mover(ids, categoria, subcategoria) {
      // Una sola sentencia: pueden ser cientos de filas y el trigger de `rev`
      // versiona cada una.
      const { count } = await prisma.producto.updateMany({
        where: { id: { in: [...ids] } },
        data: { subcategoria: categoria, subdivision: subcategoria },
      })
      return count
    },
  }
}

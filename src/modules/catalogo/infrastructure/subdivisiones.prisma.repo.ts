import type { PrismaClient } from '@prisma-cliente'
import type { RepoSubdivisiones } from '../application/renombrar-subdivision'

export function crearRepoSubdivisiones(prisma: PrismaClient): RepoSubdivisiones {
  return {
    contar: (subcategoria, subdivision) =>
      prisma.producto.count({ where: { subcategoria, subdivision } }),

    async renombrar(subcategoria, anterior, nueva) {
      // Una sola sentencia, igual que al renombrar una sección: el trigger de
      // `rev` versiona cada fila y una subsección puede tener cientos.
      const { count } = await prisma.producto.updateMany({
        where: { subcategoria, subdivision: anterior },
        data: { subdivision: nueva },
      })
      return count
    },
  }
}

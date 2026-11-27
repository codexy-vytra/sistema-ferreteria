import { Prisma, type PrismaClient } from '@prisma-cliente'
import type { RepoOrdenDeLaLista } from '../application/mover-categoria'

export function crearRepoOrden(prisma: PrismaClient): RepoOrdenDeLaLista {
  return {
    todos() {
      return prisma.producto.findMany({
        where: { eliminadoEn: null },
        select: { id: true, orden: true, subcategoria: true },
        orderBy: { orden: 'asc' },
      })
    },

    async reordenar(nuevos) {
      // De a lotes y en una sentencia por lote: mover una categoría puede
      // tocar cientos de filas y el trigger de `rev` versiona cada una.
      const LOTE = 500
      let hechos = 0
      for (let i = 0; i < nuevos.length; i += LOTE) {
        const lote = nuevos.slice(i, i + LOTE)
        const valores = Prisma.join(lote.map((n) => Prisma.sql`(${n.id}, ${n.orden}::int)`))
        hechos += await prisma.$executeRaw`
          UPDATE "Producto" p
             SET "orden" = v.orden
            FROM (VALUES ${valores}) AS v(id, orden)
           WHERE p.id = v.id
        `
      }
      return hechos
    },
  }
}

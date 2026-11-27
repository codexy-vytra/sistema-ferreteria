import type { PrismaClient } from '@prisma-cliente'
import type { RepoUsuarios } from '../application/puertos'

export function crearRepoUsuarios(prisma: PrismaClient): RepoUsuarios {
  return {
    async porNombreDeUsuario(usuario) {
      const u = await prisma.usuario.findUnique({
        where: { usuario },
        select: {
          id: true,
          usuario: true,
          nombre: true,
          rol: true,
          passwordHash: true,
          activo: true,
        },
      })
      return u
    },

    async registrarAcceso(id) {
      // No se espera el resultado ni se deja que un fallo acá tumbe el ingreso:
      // es un dato de auditoría, no parte de la autenticación.
      await prisma.usuario
        .update({ where: { id }, data: { ultimoAccesoEn: new Date() } })
        .catch(() => undefined)
    },
  }
}

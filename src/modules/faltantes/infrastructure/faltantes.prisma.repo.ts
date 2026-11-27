import type { PrismaClient } from '@prisma-cliente'
import type {
  AnotarFaltante,
  EstadoFaltante,
  FaltanteListado,
  GrupoDeProveedor,
  ProveedorElegible,
} from '@/modules/faltantes/contratos'
import type { RepoFaltantes } from '../application/puertos'

/**
 * Los faltantes contra Prisma.
 *
 * La pieza que importa es `anotar`: una sola sentencia que inserta o, si el
 * artículo ya estaba anotado para ese proveedor, le suma la cantidad.
 */
export function crearRepoFaltantes(prisma: PrismaClient): RepoFaltantes {
  return {
    async anotar(datos: AnotarFaltante, usuarioId: string) {
      const productoId = datos.codigoInterno
        ? ((
            await prisma.producto.findUnique({
              where: { codigoInterno: datos.codigoInterno },
              select: { id: true },
            })
          )?.id ?? null)
        : null

      // Insertar y sumar, en UNA sentencia.
      //
      // El `ON CONFLICT` se apoya en el índice parcial único de
      // (proveedorId, productoId) para los renglones PENDIENTE. Leer primero
      // para ver si ya estaba y después decidir dejaría una ventana por la que
      // se cuelan dos cajas anotando el mismo artículo, y quedarían dos
      // renglones del mismo producto para el mismo proveedor.
      //
      // El predicado del WHERE repite el del índice porque Postgres lo exige:
      // sin él no sabe a qué índice parcial se refiere el conflicto.
      await prisma.$executeRaw`
        INSERT INTO "Faltante"
               ("proveedorId", "productoId", "descripcion", "codigoInterno",
                "cantidad", "estado", "notas", "anotadoPorId", "actualizadoEn")
        VALUES (${datos.proveedorId}, ${productoId}, ${datos.descripcion},
                ${datos.codigoInterno}, ${datos.cantidad}::decimal, 'PENDIENTE',
                ${datos.notas}, ${usuarioId}, NOW())
        ON CONFLICT ("proveedorId", "productoId")
          WHERE "estado" = 'PENDIENTE'
            AND "productoId" IS NOT NULL
            AND "proveedorId" IS NOT NULL
        DO UPDATE SET
            "cantidad"      = "Faltante"."cantidad" + EXCLUDED."cantidad",
            "descripcion"   = EXCLUDED."descripcion",
            -- La nota nueva no pisa la vieja si viene vacía: lo que ya estaba
            -- escrito en la lista es información que alguien se tomó el
            -- trabajo de anotar.
            "notas"         = COALESCE(EXCLUDED."notas", "Faltante"."notas"),
            "actualizadoEn" = NOW()
      `
    },

    async listar({ soloAbiertos }) {
      const filas = await prisma.faltante.findMany({
        where: soloAbiertos ? { estado: { in: ['PENDIENTE', 'PEDIDO'] } } : {},
        select: {
          id: true,
          descripcion: true,
          codigoInterno: true,
          cantidad: true,
          estado: true,
          notas: true,
          creadoEn: true,
          proveedorId: true,
          proveedor: { select: { nombre: true } },
          anotadoPor: { select: { nombre: true } },
          producto: {
            select: {
              marca: true,
              codigosExternos: true,
              proveedores: { select: { proveedorId: true, codigoProveedor: true } },
            },
          },
        },
        // Lo más viejo primero: lo que lleva más tiempo esperando es lo que
        // más urge pedir.
        orderBy: [{ estado: 'asc' }, { creadoEn: 'asc' }],
      })

      const grupos = new Map<string, GrupoDeProveedor>()
      for (const f of filas) {
        const clave = f.proveedorId ?? ''
        let grupo = grupos.get(clave)
        if (!grupo) {
          grupo = {
            proveedorId: f.proveedorId,
            proveedor: f.proveedor?.nombre ?? 'Sin proveedor',
            renglones: [],
            porPedir: 0,
          }
          grupos.set(clave, grupo)
        }
        const renglon: FaltanteListado = {
          id: f.id,
          descripcion: f.descripcion,
          codigoInterno: f.codigoInterno,
          cantidad: f.cantidad.toString(),
          estado: f.estado,
          notas: f.notas,
          // El código del proveedor sale de dos lados: el que la planilla
          // dejó pegado adentro del nombre, y el de la tabla puente cuando
          // es el proveedor al que se le está pidiendo. Van los dos sin
          // repetir, porque muchas veces uno es el viejo y otro el nuevo.
          codigosProveedor: [
            ...new Set([
              ...(f.producto?.proveedores
                .filter((pp) => pp.proveedorId === f.proveedorId)
                .map((pp) => pp.codigoProveedor)
                .filter((c): c is string => !!c) ?? []),
              ...(f.producto?.codigosExternos ?? []),
            ]),
          ],
          marca: f.producto?.marca ?? null,
          anotadoPor: f.anotadoPor?.nombre ?? null,
          creadoEn: f.creadoEn.toISOString(),
        }
        grupo.renglones.push(renglon)
        if (f.estado === 'PENDIENTE') grupo.porPedir++
      }

      // Los proveedores con cosas por pedir van primero: es lo que se mira al
      // abrir la pantalla. "Sin proveedor" queda al final, porque es la bolsa
      // de lo que todavía hay que decidir a quién comprárselo.
      return [...grupos.values()].sort((a, b) => {
        if (a.proveedorId === null) return 1
        if (b.proveedorId === null) return -1
        if (a.porPedir !== b.porPedir) return b.porPedir - a.porPedir
        return a.proveedor.localeCompare(b.proveedor, 'es')
      })
    },

    async estadoDe(id) {
      const f = await prisma.faltante.findUnique({ where: { id }, select: { estado: true } })
      return f?.estado ?? null
    },

    async cambiarEstado(id, estado: EstadoFaltante) {
      await prisma.faltante.update({
        where: { id },
        data: {
          estado,
          // Las fechas son parte del estado y se ponen acá, no en la pantalla:
          // el reloj del servidor es el único que no miente.
          pedidoEn: estado === 'PEDIDO' ? new Date() : undefined,
          recibidoEn: estado === 'RECIBIDO' ? new Date() : undefined,
        },
      })
    },

    async cambiarCantidad(id, cantidad) {
      await prisma.faltante.update({ where: { id }, data: { cantidad } })
    },

    async borrar(id) {
      await prisma.faltante.delete({ where: { id } })
    },

    async proveedores(): Promise<ProveedorElegible[]> {
      return prisma.proveedor.findMany({
        where: { activo: true },
        select: { id: true, nombre: true },
        orderBy: { nombre: 'asc' },
      })
    },

    async proveedorSugerido(codigoInterno) {
      const p = await prisma.producto.findUnique({
        where: { codigoInterno },
        select: {
          proveedores: {
            where: { esPrincipal: true },
            select: { proveedorId: true },
            take: 1,
          },
        },
      })
      return p?.proveedores[0]?.proveedorId ?? null
    },
  }
}

import { Prisma, type PrismaClient } from '@prisma-cliente'
import { Dinero, sumarDinero } from '@/shared/dominio/dinero'
import { recienCruzaElMinimo } from '@/shared/dominio/semaforo-de-stock'
import {
  FallaPasajeraError,
  ProductoDeVentaInexistenteError,
  VentaDuplicadaError,
} from '../domain/errores'
import type { ExistenciaDespues, VentaRegistrada } from '../contratos'
import type { MedioPago } from '../domain/medios-pago'
import type { RepoVentas, VentaParaGrabar } from '../application/registrar-venta'

/**
 * Las ventas contra Prisma. Es el único archivo del módulo que sabe que existe
 * una base de datos.
 *
 * Todo pasa dentro de UNA transacción interactiva: la venta, sus renglones, el
 * pago y los movimientos de stock. Si algo falla en el medio no queda media
 * venta registrada ni stock descontado de una venta que no existe.
 *
 * Eso obliga, en producción, a que el adaptador de Neon sea el de WebSocket:
 * el HTTP no soporta transacciones interactivas.
 */

/** Lo que se necesita saber del producto para congelarlo en la venta. */
interface ProductoDeVenta {
  id: string
  codigoInterno: string
  nombre: string
  costo: Prisma.Decimal
  unidadMedida: string
  categoriaNombre: string | null
  stockMinimo: number
  controlaStock: boolean
  /** A quién se le pide, para poder anotarlo solo cuando se termina. */
  proveedorId: string | null
}

/**
 * Cuánto se le da a la transacción de una venta.
 *
 * Los valores de fábrica de Prisma son 2 segundos para abrirla y 5 para
 * correrla, y en producción eso no alcanza: Neon **suspende la base a los
 * cinco minutos sin consultas** en el plan gratuito, y despertarla tarda uno
 * a tres segundos. Con 2 segundos para abrir, la primera venta después de un
 * rato tranquilo fallaba con P2028 y el vendedor veía "probá de nuevo" con el
 * cliente enfrente.
 *
 * No son generosos porque sí: el tope sigue muy por debajo de los 60 segundos
 * de una función de Vercel, y la transacción descuenta stock, así que tenerla
 * abierta de más traba a las otras dos cajas. Lo que se compra con estos
 * números es el despertar de la base, no lentitud propia.
 */
const TIEMPOS = { maxWait: 10_000, timeout: 15_000 } as const

/**
 * Las fallas que son del momento y no de la venta.
 *
 * Se reconocen por código y no por el texto del mensaje, que cambia entre
 * versiones. Lo que tienen en común es que volver a intentar puede andar:
 *
 *   P2028  no se pudo abrir la transacción a tiempo (la base despertando)
 *   P1001  no se llega a la base
 *   P1002  la base no contestó a tiempo
 *   P1008  se agotó el tiempo de la operación
 *   P1017  el servidor cerró la conexión
 */
const PASAJEROS = new Set(['P2028', 'P1001', 'P1002', 'P1008', 'P1017'])

function pasajero(error: unknown): string | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError && PASAJEROS.has(error.code)) {
    return error.code
  }

  // La clave foránea del pago contra su propia venta.
  //
  // Como error de datos es imposible: la venta y el pago se crean en la MISMA
  // sentencia, así que el padre no puede faltar. Cuando aparece es porque la
  // conexión se cayó en el medio y el adaptador informó cualquier cosa. Se
  // acota a esa restricción y no a cualquier P2003: una clave foránea de
  // verdad —un producto que no existe— tiene que fallar y no reintentarse.
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2003' &&
    /PagoVenta_ventaId_fkey/.test(error.message)
  ) {
    return 'la conexión se cortó al grabar el pago'
  }
  // Una conexión que se cae no siempre llega como error de Prisma: cuando se
  // corta el socket, el adaptador la deja pasar tal cual.
  if (error instanceof Prisma.PrismaClientInitializationError) return 'sin conexión'
  if (
    error instanceof Error &&
    /ECONNRESET|ETIMEDOUT|socket hang up|Connection terminated/i.test(error.message)
  ) {
    return error.message.slice(0, 60)
  }
  return null
}

export function crearRepoVentas(prisma: PrismaClient): RepoVentas {
  return {
    async registrar(venta: VentaParaGrabar): Promise<VentaRegistrada> {
      const codigos = venta.lineas.map((l) => l.codigoInterno)

      try {
        return await prisma.$transaction(async (tx) => {
          const productos = await buscarProductos(tx, codigos)

          const faltante = codigos.find((c) => !productos.has(c))
          if (faltante) throw new ProductoDeVentaInexistenteError(faltante)

          // El costo se toma de la base, nunca de lo que mandó el navegador: un
          // vendedor ni siquiera lo recibe, y de él sale el margen histórico.
          const costoTotal = sumarDinero(
            venta.lineas.map((l) =>
              Dinero.desde(productos.get(l.codigoInterno)!.costo.toString()).multiplicarPor(
                l.cantidad,
              ),
            ),
          ).aString()

          const creada = await tx.venta.create({
            data: {
              clientRequestId: venta.clientRequestId,
              usuarioId: venta.usuarioId,
              subtotal: venta.subtotal,
              total: venta.total,
              redondeo: venta.redondeo,
              costoTotal,
              fechaCliente: venta.fechaCliente,
              items: {
                create: venta.lineas.map((l, orden) => {
                  const p = productos.get(l.codigoInterno)!
                  return {
                    productoId: p.id,
                    codigoInterno: l.codigoInterno,
                    nombre: l.nombre,
                    categoriaNombre: p.categoriaNombre,
                    unidadMedida: p.unidadMedida,
                    cantidad: l.cantidad,
                    precioUnitario: l.precioUnitario,
                    precioListaSnap: l.precioListaSnap,
                    costoUnitario: p.costo,
                    subtotal: l.subtotal,
                    motivoDevolucion: l.devolucion?.motivo ?? null,
                    detalleDevolucion: l.devolucion?.detalle.trim() || null,
                    orden,
                  }
                }),
              },
              pagos: {
                create: {
                  medio: venta.medio,
                  monto: venta.total,
                  recibido: venta.recibido,
                  vuelto: venta.vuelto,
                },
              },
            },
            select: { id: true, numero: true, fecha: true },
          })

          // `create` no debería devolver nada vacío nunca, pero se vio pasar
          // cuando la conexión se cae en el medio. Sin esto, lo que llega
          // arriba es un "no se puede leer id de null" que no dice nada y
          // además no se reintenta.
          if (!creada) throw new FallaPasajeraError('la base devolvió una venta vacía')

          const existencias = await descontarStock(tx, creada.id, venta, productos)

          return {
            existencias,
            id: creada.id,
            numero: creada.numero,
            fecha: creada.fecha.toISOString(),
            medio: venta.medio,
            total: venta.total,
            redondeo: venta.redondeo,
            vuelto: venta.vuelto,
            repetida: false,
          }
        }, TIEMPOS)
      } catch (error) {
        // P2002 es la violación de `clientRequestId @unique`: la venta ya estaba.
        // La garantía de no duplicar está acá, en la base, y no en un `if` que
        // consulte antes: dos requests simultáneos pasan los dos por el `if`.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new VentaDuplicadaError(venta.clientRequestId)
        }
        // Lo que es del momento se marca como tal para que el caso de uso
        // vuelva a intentar. Acá se traduce de códigos de Prisma a un error
        // del dominio: arriba no tiene por qué saber qué es un P2028.
        const causa = pasajero(error)
        if (causa) throw new FallaPasajeraError(causa)
        throw error
      }
    },

    async buscarPorClientRequestId(clientRequestId) {
      const venta = await prisma.venta.findUnique({
        where: { clientRequestId },
        select: {
          id: true,
          numero: true,
          fecha: true,
          total: true,
          redondeo: true,
          pagos: { select: { medio: true, vuelto: true }, take: 1 },
        },
      })
      if (!venta) return null

      return {
        id: venta.id,
        numero: venta.numero,
        fecha: venta.fecha.toISOString(),
        medio: (venta.pagos[0]?.medio ?? 'EFECTIVO') as MedioPago,
        total: venta.total.toString(),
        redondeo: venta.redondeo.toString(),
        // Una venta repetida no descuenta de nuevo: ya descontó cuando se
        // registró. Devolver existencias acá haría que la pantalla baje los
        // números por segunda vez.
        existencias: [],
        vuelto: venta.pagos[0]?.vuelto?.toString() ?? null,
        repetida: true,
      }
    },
  }
}

/** Prisma dentro de una transacción interactiva. */
type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0]

async function buscarProductos(tx: Tx, codigos: string[]): Promise<Map<string, ProductoDeVenta>> {
  const filas = await tx.producto.findMany({
    where: { codigoInterno: { in: codigos } },
    select: {
      id: true,
      codigoInterno: true,
      nombre: true,
      costo: true,
      unidadMedida: true,
      stockMinimo: true,
      controlaStock: true,
      categoria: { select: { nombre: true } },
      proveedores: {
        where: { esPrincipal: true },
        select: { proveedorId: true },
        take: 1,
      },
    },
  })

  return new Map(
    filas.map((f) => [
      f.codigoInterno,
      {
        id: f.id,
        codigoInterno: f.codigoInterno,
        nombre: f.nombre,
        costo: f.costo,
        unidadMedida: f.unidadMedida,
        categoriaNombre: f.categoria?.nombre ?? null,
        stockMinimo: Number(f.stockMinimo),
        controlaStock: f.controlaStock,
        proveedorId: f.proveedores[0]?.proveedorId ?? null,
      },
    ]),
  )
}

/**
 * Descuenta el stock y anota los movimientos.
 *
 * Dos cosas que no se pueden cambiar sin romper algo:
 *
 * **Los ítems se recorren ordenados por `productoId`.** Sin eso, dos ventas
 * simultáneas con los mismos dos productos en orden inverso se bloquean
 * mutuamente, y ese deadlock solo aparece en producción con las tres cajas
 * andando.
 *
 * **La condición y la escritura van en UNA sola sentencia.** Un `SELECT` para
 * ver si alcanza y después un `UPDATE` deja una ventana por la que se cuela
 * otra caja, y las dos venden la última unidad.
 *
 * Si no hay stock suficiente, la venta NO se rechaza: ya ocurrió, el cliente se
 * está llevando la mercadería. Queda sin movimiento de stock, que es lo honesto
 * —el saldo no se movió porque no había de dónde— y la diferencia se ve en el
 * libro mayor. Hoy esto pasa siempre, porque el stock todavía no está cargado:
 * eso es la Fase 4, y cuando se cargue este mismo código empieza a descontar.
 *
 * **Las devoluciones dependen del motivo.** Lo que no le sirvió vuelve al
 * estante y suma. Lo fallado no se puede volver a vender: no se toca el stock,
 * y queda en el renglón de la venta, que es lo que lista Cambios y
 * devoluciones.
 */
async function descontarStock(
  tx: Tx,
  ventaId: string,
  venta: VentaParaGrabar,
  productos: Map<string, ProductoDeVenta>,
): Promise<ExistenciaDespues[]> {
  const movimientos = venta.lineas
    .map((l) => ({
      producto: productos.get(l.codigoInterno)!,
      cantidad: l.cantidad,
      devolucion: l.devolucion,
    }))
    .sort((a, b) => (a.producto.id < b.producto.id ? -1 : a.producto.id > b.producto.id ? 1 : 0))

  const despues: ExistenciaDespues[] = []

  for (const { producto, cantidad, devolucion } of movimientos) {
    const productoId = producto.id

    if (devolucion) {
      if (devolucion.motivo !== 'NO_LE_SIRVIO') continue
      const vuelta = await devolverAlEstante(tx, ventaId, venta.usuarioId, producto, cantidad)
      if (vuelta) despues.push(vuelta)
      continue
    }

    // La cantidad se liga como texto y se castea: un float8 convertido a
    // decimal por el motor es una fuente de diferencias de centésima que no
    // tiene por qué existir.
    const cant = String(cantidad)

    const filas = await tx.$queryRaw<{ stock: Prisma.Decimal }[]>`
      UPDATE "Producto"
         SET stock       = stock - ${cant}::decimal,
             popularidad = popularidad + 1
       WHERE id = ${productoId}
         AND "controlaStock" = true
         AND stock >= ${cant}::decimal
      RETURNING stock
    `

    const saldo = filas[0]?.stock
    if (saldo === undefined) {
      // No alcanzaba el stock. La popularidad sube igual: es lo que ordena los
      // resultados de la búsqueda, y el artículo se vendió.
      await tx.$executeRaw`
        UPDATE "Producto" SET popularidad = popularidad + 1 WHERE id = ${productoId}
      `
      continue
    }

    const stockNuevo = Number(saldo)
    // El stock de antes no hace falta leerlo: es el de ahora más lo que se
    // acaba de descontar. Pedirlo en otra consulta abriría la misma ventana
    // que el UPDATE condicional está para cerrar.
    const antes = {
      stock: stockNuevo + cantidad,
      stockMinimo: producto.stockMinimo,
      controlaStock: producto.controlaStock,
    }
    const seAnoto =
      recienCruzaElMinimo(antes, stockNuevo) &&
      (await anotarQueFalta(tx, producto, venta.usuarioId))

    despues.push({ codigoInterno: producto.codigoInterno, stock: stockNuevo, anotado: seAnoto })

    await tx.movimientoStock.create({
      data: {
        productoId,
        tipo: 'VENTA',
        // Negativo: es una salida. El libro mayor guarda el signo.
        cantidad: new Prisma.Decimal(cantidad).negated(),
        saldoResultante: saldo,
        ventaId,
        usuarioId: venta.usuarioId,
      },
    })
  }

  return despues
}

/**
 * Vuelve al estante lo que el cliente devolvió porque no le sirvió.
 *
 * Suma sin condición: no hay forma de que devolver deje el stock en negativo.
 * Lo que no controla stock --lo que se vende a granel-- no se toca, igual
 * que al vender.
 */
async function devolverAlEstante(
  tx: Tx,
  ventaId: string,
  usuarioId: string,
  producto: ProductoDeVenta,
  cantidad: number,
): Promise<ExistenciaDespues | null> {
  // La cantidad llega negativa: es la de la devolución. Al estante vuelve
  // en positivo.
  const vuelven = new Prisma.Decimal(String(cantidad)).abs()

  const filas = await tx.$queryRaw<{ stock: Prisma.Decimal }[]>`
    UPDATE "Producto"
       SET stock = stock + ${vuelven.toString()}::decimal
     WHERE id = ${producto.id}
       AND "controlaStock" = true
    RETURNING stock
  `
  const saldo = filas[0]?.stock
  if (saldo === undefined) return null

  await tx.movimientoStock.create({
    data: {
      productoId: producto.id,
      tipo: 'DEVOLUCION',
      cantidad: vuelven,
      saldoResultante: saldo,
      ventaId,
      usuarioId,
    },
  })

  return { codigoInterno: producto.codigoInterno, stock: Number(saldo), anotado: false }
}

/**
 * Anota el artículo en la lista de pedidos, sin duplicar.
 *
 * Se apoya en la misma sentencia que usa el anotador a mano: el `ON
 * CONFLICT` del índice parcial evita que queden dos renglones del mismo
 * artículo para el mismo proveedor. Acá casi nunca hace falta --la regla de
 * cruce hace que esto corra una sola vez-- pero dos cajas vendiendo lo
 * último al mismo tiempo sí pueden entrar juntas.
 *
 * Sin proveedor no se anota: el renglón quedaría colgando de ningún lado y
 * nadie lo vería al armar el pedido. Ahí mejor que lo anote una persona.
 */
async function anotarQueFalta(
  tx: Tx,
  producto: ProductoDeVenta,
  usuarioId: string,
): Promise<boolean> {
  if (producto.proveedorId === null) return false

  // Se pide el mínimo: es lo que el dueño declaró que quiere tener.
  const cantidad = Math.max(producto.stockMinimo, 1)

  await tx.$executeRaw`
    INSERT INTO "Faltante"
           ("proveedorId", "productoId", "descripcion", "codigoInterno",
            "cantidad", "estado", "notas", "anotadoPorId", "actualizadoEn")
    VALUES (${producto.proveedorId}, ${producto.id}, ${producto.nombre},
            ${producto.codigoInterno}, ${String(cantidad)}::decimal, 'PENDIENTE',
            'Se anotó solo: llegó al mínimo', ${usuarioId}, NOW())
    ON CONFLICT ("proveedorId", "productoId")
      WHERE "estado" = 'PENDIENTE'
        AND "productoId" IS NOT NULL
        AND "proveedorId" IS NOT NULL
    DO NOTHING
  `
  return true
}

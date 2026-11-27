import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../generated/prisma/client'
import { DESCUENTO_EFECTIVO_SEGUN_PLANILLA } from '../src/modules/precios/domain/calculadora'

/**
 * Datos iniciales del sistema.
 *
 * Es idempotente: se puede correr las veces que haga falta sin duplicar nada.
 * No carga productos: el catálogo real entra por el importador (Fase 1), a
 * partir del archivo de la ferretería.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Administrador inicial.
//
// La contraseña NO se escribe acá: viene de ADMIN_PASSWORD, que vive en `.env`
// (que está fuera del repositorio) y en las variables de entorno de Vercel.
// Una contraseña real en el código queda en el historial de git para siempre,
// y seguiría ahí aunque después se borre la línea.
//
// En desarrollo, si no está definida, se usa una de descarte que es obviamente
// falsa. En producción el seed se niega a correr sin ADMIN_PASSWORD.
// ─────────────────────────────────────────────────────────────────────────────
const ADMIN_USUARIO = process.env['ADMIN_USUARIO'] ?? 'admin'
const ADMIN_NOMBRE = process.env['ADMIN_NOMBRE'] ?? 'Mi Ferretería'

const ADMIN_PASSWORD = (() => {
  const desdeEntorno = process.env['ADMIN_PASSWORD']
  if (desdeEntorno) return desdeEntorno
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error(
      'Falta ADMIN_PASSWORD. En producción el seed no inventa una contraseña: ' +
        'definila como variable de entorno antes de correrlo.',
    )
  }
  return 'cambiame-solo-para-desarrollo'
})()

const url = process.env['DIRECT_DATABASE_URL'] ?? process.env['DATABASE_URL']
if (!url) throw new Error('Falta DATABASE_URL para correr el seed.')

const prisma = new PrismaClient({
  adapter: url.includes('neon.tech')
    ? new PrismaNeon({ connectionString: url })
    : new PrismaPg({ connectionString: url }),
})

/** Rubros típicos de una ferretería argentina. Se pueden editar desde la app. */
const CATEGORIAS = [
  'Sanitarios',
  'Plomería',
  'Pinturería',
  'Bulonería',
  'Herramientas manuales',
  'Herramientas eléctricas',
  'Electricidad',
  'Cerrajería',
  'Adhesivos y selladores',
  'Abrasivos',
  'Jardín y riego',
  'Seguridad e indumentaria',
  'Construcción',
  'Varios',
]

function aSlug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

async function main() {
  // ── Usuario administrador ──────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12)
  const admin = await prisma.usuario.upsert({
    where: { usuario: ADMIN_USUARIO },
    update: {},
    create: {
      usuario: ADMIN_USUARIO,
      nombre: ADMIN_NOMBRE,
      passwordHash,
      rol: 'ADMIN',
    },
  })
  console.log(`Usuario administrador: ${admin.usuario}`)

  // ── Categorías ─────────────────────────────────────────────────────────────
  for (const [indice, nombre] of CATEGORIAS.entries()) {
    await prisma.categoria.upsert({
      where: { nombre },
      update: { orden: indice },
      create: { nombre, slug: aSlug(nombre), orden: indice },
    })
  }
  console.log(`Categorías: ${CATEGORIAS.length}`)

  // ── Regla de precios por defecto ───────────────────────────────────────────
  //
  // Valores provisorios hasta que llegue la fórmula real de la ferretería.
  // Cuando llegue, se cambian desde la pantalla de configuración: no hay nada
  // hardcodeado en el código.
  const reglaExistente = await prisma.reglaPrecio.findFirst({
    where: { claveRegla: 'global-por-defecto' },
  })

  if (!reglaExistente) {
    await prisma.reglaPrecio.create({
      data: {
        claveRegla: 'global-por-defecto',
        version: 1,
        nombre: 'Regla general (provisoria)',
        alcance: 'GLOBAL',
        prioridad: 0,
        // Markup e IVA quedan en cero porque hoy el precio de lista viene
        // cargado a mano en la planilla, no se deriva del costo. Entran en
        // juego cuando se empiecen a importar listas de proveedores.
        markupPct: '0',
        ivaPct: '0',

        // Reproduce exactamente lo que la ferreteria cobra hoy: en la planilla
        // el precio de lista es el de contado por 1,12, sin una sola excepcion
        // en las 7.288 filas con ambos precios. Visto al reves, el contado es
        // el de lista dividido 1,12, que es 10,714285...% y no 10% redondo.
        // La diferencia son unos $714 sobre un articulo de $100.000.
        descuentoEfectivoPct: DESCUENTO_EFECTIVO_SEGUN_PLANILLA,

        // Sin redondeo comercial, para no cambiarle los precios al negocio sin
        // que nadie lo decida. Se activa desde la pantalla de configuracion.
        modoRedondeo: 'SIN_REDONDEO',
        pasoRedondeoLista: '1',
        pasoRedondeoEfectivo: '1',
        creadaPorId: admin.id,
      },
    })
    console.log('Regla de precios por defecto creada')
  }

  // ── Configuración base ─────────────────────────────────────────────────────
  const configuracion: Array<{ clave: string; valor: unknown; descripcion: string }> = [
    {
      clave: 'negocio.nombre',
      valor: 'Mi Ferretería',
      descripcion: 'Nombre que se muestra en la aplicación',
    },
    {
      clave: 'ventas.permitirVenderSinStock',
      valor: true,
      descripcion:
        'En ferretería pasa seguido que el sistema diga 0 y el artículo esté en el estante. ' +
        'Con esto en true la venta avisa pero no se bloquea, y la diferencia queda registrada.',
    },
    {
      clave: 'catalogo.diasCostoDesactualizado',
      valor: 60,
      descripcion: 'A partir de cuántos días un costo se marca como desactualizado',
    },
    {
      clave: 'busqueda.sinonimos',
      valor: {
        '1/2': ['0.5', 'media', 'medio'],
        '3/4': ['0.75'],
        '1/4': ['0.25', 'cuarto'],
        '"': ['pulg', 'pulgada', 'pulgadas'],
        mts: ['metro', 'metros', 'mt'],
        canio: ['caño', 'cano'],
        torn: ['tornillo', 'tornillos'],
        tar: ['tarugo', 'tarugos'],
      },
      descripcion:
        'Equivalencias de medidas y abreviaturas. Es lo que más impacto tiene en que el ' +
        'vendedor encuentre el producto al primer intento; se edita desde la aplicación.',
    },
  ]

  for (const item of configuracion) {
    await prisma.configuracion.upsert({
      where: { clave: item.clave },
      update: { descripcion: item.descripcion },
      create: { clave: item.clave, valor: item.valor as never, descripcion: item.descripcion },
    })
  }
  console.log(`Configuración: ${configuracion.length} claves`)
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ESLint } from 'eslint'
import fs from 'node:fs/promises'
import path from 'node:path'

/**
 * Tests de la arquitectura.
 *
 * Las reglas de capas de `eslint.config.mjs` son la red que sostiene la promesa
 * de que agregar funcionalidad no rompa lo que ya anda. Pero una configuración
 * de linter se desarma fácil: alcanza con un refactor de rutas, con subir una
 * versión del plugin o con que alguien agregue un `eslint-disable` amplio.
 *
 * Estos tests escriben módulos de prueba, los lintean y verifican que las
 * violaciones sigan siendo errores. Si alguna vez la red deja de atrapar, falla
 * acá y no seis meses después, cuando el dominio ya importe Prisma en veinte
 * archivos.
 *
 * Tres detalles que, si se pasan por alto, hacen que el test pase sin probar nada:
 *
 *  - Los archivos tienen que existir de verdad. `boundaries` resuelve la ruta
 *    del import para clasificarlo, y el linting con información de tipos
 *    necesita que el archivo esté en el proyecto de TypeScript.
 *  - Tienen que vivir en `src/modules/<modulo>/<capa>`, que es donde están
 *    anclados los patrones. En otra ruta no se clasifican y la regla no tiene
 *    nada que evaluar.
 *  - Las rutas que recibe ESLint son relativas a la raíz, por el mismo motivo.
 *
 * Todo se escribe primero y se lintea en una sola pasada: levantar el servicio
 * de tipos por archivo cuesta decenas de segundos.
 */

const raiz = path.resolve(import.meta.dirname, '../..')
const moduloRaiz = path.join(raiz, 'src/modules')

const MODULOS_FIXTURE = ['__fx-catalogo__', '__fx-ventas__', '__fx-busqueda__']

/** Destinos de los imports que se prueban. Existen solo para ser importados. */
const APOYO: Record<string, string> = {
  '__fx-catalogo__/domain/producto.ts': `export const precioCero = '0.00'\n`,
  '__fx-catalogo__/contratos/index.ts': `export type ProductoDTO = { codigoInterno: string }\n`,
  '__fx-catalogo__/infrastructure/repo.ts': `export const repo = { buscar: () => [] }\n`,
  '__fx-ventas__/application/registrar-venta.ts': `export const registrarVenta = () => null\n`,
  '__fx-ventas__/infrastructure/repo.ts': `export const repo = { guardar: () => null }\n`,
}

const ref = (ruta: string) => `@/modules/${ruta}`

/** Cada caso: la primera línea es dónde vive el archivo, el resto es su código. */
const CASOS: Record<string, string> = {
  // ── El dominio se mantiene puro ──
  'dominio-importa-infraestructura': `__fx-catalogo__/domain/caso-1.ts
import { repo } from '${ref('__fx-catalogo__/infrastructure/repo')}'
export const a = repo`,

  'dominio-importa-prisma': `__fx-catalogo__/domain/caso-2.ts
import { PrismaClient } from '@prisma-cliente'
export const a = PrismaClient`,

  'dominio-importa-react': `__fx-catalogo__/domain/caso-3.ts
import { useState } from 'react'
export const a = useState`,

  'dominio-importa-libreria-externa': `__fx-busqueda__/domain/caso-4.ts
import MiniSearch from 'minisearch'
export const a = MiniSearch`,

  'dominio-lee-entorno': `__fx-catalogo__/domain/caso-5.ts
export const a = process.env['DATABASE_URL']`,

  'dominio-usa-dinero': `__fx-catalogo__/domain/caso-6.ts
import { Dinero } from '@/shared/dominio/dinero'
export const a = Dinero.cero()`,

  'dominio-importa-su-propio-dominio': `__fx-catalogo__/domain/caso-7.ts
import { precioCero } from '${ref('__fx-catalogo__/domain/producto')}'
export const a = precioCero`,

  // ── Aislamiento entre módulos ──
  'modulo-importa-dominio-ajeno': `__fx-ventas__/domain/caso-8.ts
import { precioCero } from '${ref('__fx-catalogo__/domain/producto')}'
export const a = precioCero`,

  'modulo-importa-contratos-ajenos': `__fx-ventas__/application/caso-9.ts
import type { ProductoDTO } from '${ref('__fx-catalogo__/contratos')}'
export type A = ProductoDTO`,

  // ── La UI no toca infraestructura ──
  'ui-importa-infraestructura': `__fx-ventas__/ui/caso-10.ts
import { repo } from '${ref('__fx-ventas__/infrastructure/repo')}'
export const a = repo`,

  'ui-llama-caso-de-uso': `__fx-ventas__/ui/caso-11.ts
import { registrarVenta } from '${ref('__fx-ventas__/application/registrar-venta')}'
export const a = registrarVenta`,

  // ── La infraestructura sí implementa puertos ──
  'infraestructura-usa-su-aplicacion': `__fx-ventas__/infrastructure/caso-12.ts
import { registrarVenta } from '${ref('__fx-ventas__/application/registrar-venta')}'
export const a = registrarVenta`,

  // ── Dinero ──
  'convierte-decimal-a-number': `__fx-ventas__/application/caso-13.ts
export function total(d: { toNumber(): number }) { return d.toNumber() }`,
}

/** Reglas que falló cada caso, por nombre de caso. */
let resultados = new Map<string, string[]>()

async function limpiarFixtures() {
  for (const modulo of MODULOS_FIXTURE) {
    await fs.rm(path.join(moduloRaiz, modulo), { recursive: true, force: true })
  }
}

/** Escribe el archivo y devuelve su ruta relativa a la raíz, en formato POSIX. */
async function escribir(rutaRelativa: string, contenido: string): Promise<string> {
  const absoluta = path.join(moduloRaiz, rutaRelativa)
  await fs.mkdir(path.dirname(absoluta), { recursive: true })
  await fs.writeFile(absoluta, contenido, 'utf8')
  return path.relative(raiz, absoluta).split(path.sep).join('/')
}

beforeAll(async () => {
  await limpiarFixtures()

  for (const [ruta, contenido] of Object.entries(APOYO)) {
    await escribir(ruta, contenido)
  }

  const rutaPorCaso = new Map<string, string>()
  for (const [caso, bloque] of Object.entries(CASOS)) {
    const salto = bloque.indexOf('\n')
    const ruta = bloque.slice(0, salto).trim()
    const codigo = `${bloque.slice(salto + 1).trim()}\n`
    rutaPorCaso.set(caso, await escribir(ruta, codigo))
  }

  // Una sola instancia y una sola pasada, con todos los archivos ya en disco:
  // el resolver cachea el árbol de directorios, así que crear archivos después
  // de la primera corrida haría que no los vea.
  const eslint = new ESLint({ cwd: raiz })
  const salida = await eslint.lintFiles([...rutaPorCaso.values()])
  const porArchivo = new Map(salida.map((r) => [r.filePath, r.messages]))

  resultados = new Map(
    [...rutaPorCaso].map(([caso, ruta]) => {
      const mensajes = porArchivo.get(path.join(raiz, ruta)) ?? []

      // Un error fatal (de parseo o de configuración) no es una violación de
      // capa: significa que el fixture está mal armado. Conviene que se vea.
      const fatal = mensajes.find((m) => m.fatal)
      if (fatal) throw new Error(`ESLint falló al analizar ${ruta}: ${fatal.message}`)

      const reglas = mensajes
        .filter((m) => m.severity === 2 && m.ruleId !== null)
        .map((m) => m.ruleId as string)
      return [caso, reglas]
    }),
  )
}, 180_000)

afterAll(limpiarFixtures)

function reglasDe(caso: string): string[] {
  const r = resultados.get(caso)
  if (!r) throw new Error(`No hay resultado para el caso "${caso}"`)
  return r
}

describe('reglas de capas', () => {
  describe('el dominio se mantiene puro', () => {
    it('rechaza que el dominio importe infraestructura', () => {
      expect(reglasDe('dominio-importa-infraestructura')).toContain('boundaries/dependencies')
    })

    it('rechaza que el dominio importe Prisma', () => {
      expect(reglasDe('dominio-importa-prisma')).toContain('no-restricted-imports')
    })

    it('rechaza que el dominio importe React', () => {
      expect(reglasDe('dominio-importa-react')).toContain('no-restricted-imports')
    })

    it('rechaza que el dominio importe una librería de infraestructura', () => {
      expect(reglasDe('dominio-importa-libreria-externa')).toContain('no-restricted-imports')
    })

    it('rechaza que el dominio lea process.env', () => {
      expect(reglasDe('dominio-lee-entorno')).toContain('no-restricted-properties')
    })

    it('permite que el dominio use Dinero', () => {
      expect(reglasDe('dominio-usa-dinero')).toEqual([])
    })

    it('permite que el dominio importe otro archivo de su mismo dominio', () => {
      expect(reglasDe('dominio-importa-su-propio-dominio')).toEqual([])
    })
  })

  describe('aislamiento entre módulos', () => {
    it('rechaza que un módulo importe el dominio de otro', () => {
      expect(reglasDe('modulo-importa-dominio-ajeno')).toContain('boundaries/dependencies')
    })

    it('permite que un módulo importe los contratos públicos de otro', () => {
      expect(reglasDe('modulo-importa-contratos-ajenos')).toEqual([])
    })
  })

  describe('la UI no toca infraestructura', () => {
    it('rechaza que la UI importe un repositorio concreto', () => {
      expect(reglasDe('ui-importa-infraestructura')).toContain('boundaries/dependencies')
    })

    it('permite que la UI llame un caso de uso', () => {
      expect(reglasDe('ui-llama-caso-de-uso')).toEqual([])
    })
  })

  describe('la infraestructura sí puede implementar puertos', () => {
    it('permite que infraestructura importe la aplicación de su módulo', () => {
      expect(reglasDe('infraestructura-usa-su-aplicacion')).toEqual([])
    })
  })

  describe('dinero', () => {
    it('rechaza convertir un Decimal a number con toNumber()', () => {
      expect(reglasDe('convierte-decimal-a-number')).toContain('no-restricted-syntax')
    })
  })
})

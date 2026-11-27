import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import next from 'eslint-config-next'
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import boundaries from 'eslint-plugin-boundaries'

/**
 * Reglas de arquitectura.
 *
 * El objetivo es que romper una capa sea un error de CI y no una buena intención.
 * Las capas, de adentro hacia afuera:
 *
 *   domain          TypeScript puro. Sin Prisma, sin React, sin fetch. Se testea en ms.
 *   application     Casos de uso. Usan el dominio y PUERTOS (interfaces), nunca implementaciones.
 *   infrastructure  Implementa los puertos. Único lugar donde viven PrismaClient, minisearch, exceljs.
 *   ui              Componentes y hooks. Usan application y domain, nunca infrastructure.
 *   app             Solo routing y composición: arma el caso de uso con sus dependencias y renderiza.
 *
 * Entre módulos solo se cruza por `contratos/`, que es la API pública de cada uno.
 *
 * Nota: en boundaries v7 los patrones de elemento describen CARPETAS, no archivos.
 * Todo lo que cuelga de una carpeta pertenece a ese elemento.
 */
const elementos = [
  // Lo más específico primero: src/shared/dominio también encaja en src/shared/*.
  { type: 'shared-dominio', pattern: 'src/shared/dominio' },
  { type: 'shared', pattern: 'src/shared/*' },

  { type: 'contratos', pattern: 'src/modules/*/contratos', capture: ['modulo'] },
  { type: 'domain', pattern: 'src/modules/*/domain', capture: ['modulo'] },
  { type: 'application', pattern: 'src/modules/*/application', capture: ['modulo'] },
  { type: 'infrastructure', pattern: 'src/modules/*/infrastructure', capture: ['modulo'] },
  { type: 'ui', pattern: 'src/modules/*/ui', capture: ['modulo'] },

  { type: 'app', pattern: 'src/app' },
]

/** Permite importar cualquier elemento de ese tipo, de cualquier módulo. */
const cualquiera = (tipo) => ({ to: { element: { type: tipo } } })

/** Permite importar ese tipo SOLO dentro del mismo módulo. */
const mismoModulo = (tipo) => ({
  to: { element: { type: tipo, captured: { modulo: '{{from.modulo}}' } } },
})

export default tseslint.config(
  {
    ignores: [
      '.next/**',
      'generated/**',
      'node_modules/**',
      'coverage/**',
      'next-env.d.ts',
      '.agents/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...next,
  ...nextCoreWebVitals,

  // ───────────────────────────── Arquitectura ─────────────────────────────
  {
    plugins: { boundaries },
    settings: {
      'boundaries/elements': elementos,
      'boundaries/include': ['src/**/*'],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          message:
            'Capa {{from.type}} del modulo {{from.captured.modulo}} no puede importar {{to.type}} del modulo {{to.captured.modulo}}. Ver las reglas de capas en eslint.config.mjs.',
          policies: [
            // El dominio es el nucleo: no conoce a nadie salvo a si mismo.
            {
              from: [{ element: { type: 'domain' } }],
              allow: [cualquiera('shared-dominio'), mismoModulo('domain')],
            },

            // Los casos de uso orquestan el dominio a traves de puertos.
            {
              from: [{ element: { type: 'application' } }],
              allow: [
                cualquiera('shared-dominio'),
                cualquiera('shared'),
                cualquiera('contratos'),
                mismoModulo('domain'),
                mismoModulo('application'),
              ],
            },

            // La infraestructura implementa los puertos: es la unica que toca
            // librerias externas (Prisma, minisearch, exceljs).
            {
              from: [{ element: { type: 'infrastructure' } }],
              allow: [
                cualquiera('shared-dominio'),
                cualquiera('shared'),
                cualquiera('contratos'),
                mismoModulo('domain'),
                mismoModulo('application'),
                mismoModulo('infrastructure'),
              ],
            },

            // La UI llama casos de uso, nunca implementaciones concretas.
            {
              from: [{ element: { type: 'ui' } }],
              allow: [
                cualquiera('shared-dominio'),
                cualquiera('shared'),
                cualquiera('contratos'),
                mismoModulo('domain'),
                mismoModulo('application'),
                mismoModulo('ui'),
              ],
            },

            // app/ solo compone: puede ver todo.
            {
              from: [{ element: { type: 'app' } }],
              allow: [
                cualquiera('shared-dominio'),
                cualquiera('shared'),
                cualquiera('contratos'),
                cualquiera('domain'),
                cualquiera('application'),
                cualquiera('infrastructure'),
                cualquiera('ui'),
                cualquiera('app'),
              ],
            },

            // Lo compartido no depende de ningun modulo del negocio.
            {
              from: [{ element: { type: 'shared' } }],
              allow: [cualquiera('shared-dominio'), cualquiera('shared')],
            },
            {
              from: [{ element: { type: 'shared-dominio' } }],
              allow: [cualquiera('shared-dominio')],
            },

            // Los contratos son la cara publica del modulo: pueden envolver tipos
            // de SU PROPIO dominio (un enum de roles, por ejemplo) para que el
            // resto de la aplicacion los use sin asomarse al dominio ajeno. Lo
            // que no pueden es depender de otro modulo.
            {
              from: [{ element: { type: 'contratos' } }],
              allow: [cualquiera('shared-dominio'), cualquiera('shared'), mismoModulo('domain')],
            },
          ],
        },
      ],
      'boundaries/no-unknown-files': 'off',
      'boundaries/no-private': 'off',
    },
  },

  // ─────────────────── El dominio se mantiene puro ───────────────────
  {
    files: ['src/modules/*/domain/**/*.ts', 'src/shared/dominio/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@prisma/*', '@prisma-cliente', '.prisma/*'],
              message:
                'El dominio no conoce Prisma. Definí un puerto en application/ y que lo implemente infrastructure/.',
            },
            {
              group: ['react', 'react-dom', 'next', 'next/*'],
              message: 'El dominio es TypeScript puro: sin React ni Next.',
            },
            {
              group: ['minisearch', 'exceljs', 'papaparse', 'idb', 'bcryptjs', 'jose', 'pg'],
              message: 'Las librerías externas van en infrastructure/, detrás de un puerto.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'El dominio no hace I/O.' },
        { name: 'localStorage', message: 'El dominio no hace I/O.' },
        { name: 'indexedDB', message: 'El dominio no hace I/O.' },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'El dominio no lee el entorno: recibí la configuración como parámetro.',
        },
      ],
    },
  },

  // ─────────────────── Dinero: nunca convertir a number ───────────────────
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['src/shared/dominio/dinero.ts', 'src/**/*.test.ts', 'src/**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='toNumber']",
          message:
            'No convertir un Decimal a number: se pierde precisión en silencio. Usá Dinero (src/shared/dominio/dinero.ts) y serializá como string.',
        },
      ],
    },
  },

  // ───────── Reglas que necesitan información de tipos ─────────
  // Van en su propio bloque con el parser de typescript-eslint y projectService,
  // para no aplicarse a los archivos de configuración en JS.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'tests/**/*.ts', 'prisma/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
    },
  },

  // ───────────────────────────── Generales ─────────────────────────────
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  // Los tests y los scripts pueden hacer lo que necesiten.
  {
    files: ['**/*.test.ts', '**/*.test.tsx', 'tests/**/*', 'scripts/**/*', 'prisma/seed.ts'],
    rules: {
      'boundaries/dependencies': 'off',
      'no-console': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
)

import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const alias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
  '@prisma-cliente': fileURLToPath(new URL('./generated/prisma/client.ts', import.meta.url)),
}

const comun = {
  globals: true,
  setupFiles: ['./tests/setup.ts'],
  // El cache de transformaciones entre corridas queda DESACTIVADO a proposito.
  // Ahorraba unos segundos, pero sirvio una version vieja de un modulo despues
  // de editarlo y los tests de integracion corrieron contra la base equivocada,
  // vaciando el catalogo de desarrollo. No vale la pena ese riesgo.
  fsModuleCache: false,
}

export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/app/**', 'src/**/ui/**'],
      // El dominio es el núcleo del negocio: se exige cobertura alta ahí y no
      // en todos lados.
      thresholds: {
        'src/modules/*/domain/**': { statements: 90, branches: 85, functions: 90, lines: 90 },
        'src/shared/dominio/**': { statements: 95, branches: 90, functions: 95, lines: 95 },
      },
    },

    projects: [
      {
        test: {
          ...comun,
          name: 'unidad',
          // El dominio corre en Node, que es mucho mas rapido que levantar
          // jsdom. Los tests de componentes piden DOM con un docblock al
          // principio del archivo:  /** @vitest-environment jsdom */
          environment: 'node',
          include: ['src/**/*.test.{ts,tsx}', 'tests/unidad/**/*.test.ts', 'tests/arquitectura/**/*.test.ts'],
          testTimeout: 180_000, // los de arquitectura levantan ESLint con tipos
          hookTimeout: 180_000,
        },
      },
      {
        test: {
          ...comun,
          name: 'integracion',
          environment: 'node',
          include: ['tests/integracion/**/*.test.ts'],

          // UN SOLO PROCESO, sin paralelismo entre archivos.
          //
          // Todos los archivos de integración comparten la misma base y la
          // vacían entre casos. Corriendo en paralelo se borran los datos unos
          // a otros: los tests fallan de a montones y de forma distinta en
          // cada corrida, que es la peor manera de fallar.
          fileParallelism: false,

          // La primera conexion contra Postgres es lenta en frio; 10 s por
          // defecto no alcanzan y el primer hook se cae sin que haya nada roto.
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
})

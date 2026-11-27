import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Las migraciones usan la conexión DIRECTA (sin pooler): el pooler de Neon
    // no soporta las sentencias DDL en sesión que necesita el motor de migración.
    url: process.env['DIRECT_DATABASE_URL'] ?? process.env['DATABASE_URL'],
    shadowDatabaseUrl: process.env['SHADOW_DATABASE_URL'],
  },
})

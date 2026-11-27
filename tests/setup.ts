// Carga .env antes que cualquier test: los de integracion necesitan DATABASE_URL.
import 'dotenv/config'
import '@testing-library/jest-dom/vitest'

// Todo el sistema razona en hora de Argentina. Fijarlo aca evita que un test
// pase en una maquina y falle en CI por la zona horaria del runner.
process.env.TZ = 'America/Argentina/Buenos_Aires'

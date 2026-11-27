import { z } from 'zod'
import { ROLES, type Rol } from '../domain/roles'

/**
 * Contrato público del módulo de autenticación.
 *
 * Es lo único que los demás módulos y las rutas pueden importar de acá. Los
 * mismos esquemas validan en el navegador y en el servidor, así que no pueden
 * desincronizarse.
 */

export { ROLES, type Rol }

export const credencialesSchema = z.object({
  // Se normaliza a minúsculas y sin espacios: nadie debería quedar afuera por
  // haber tipeado "Admin" con mayúsculas al apuro.
  usuario: z
    .string()
    .trim()
    .min(1, 'Escribí tu usuario')
    .transform((s) => s.toLowerCase()),
  password: z.string().min(1, 'Escribí tu contraseña'),
})

export type Credenciales = z.infer<typeof credencialesSchema>

/** Lo que viaja en el token y queda disponible en toda la aplicación. */
export interface SesionUsuario {
  id: string
  usuario: string
  nombre: string
  rol: Rol
}

export const respuestaLoginSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), usuario: z.object({ nombre: z.string(), rol: z.enum(ROLES) }) }),
  z.object({ ok: z.literal(false), error: z.string() }),
])

export type RespuestaLogin = z.infer<typeof respuestaLoginSchema>

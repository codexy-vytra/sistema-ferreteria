/**
 * Los roles del sistema.
 *
 * Viven en el dominio porque son una regla del negocio, no un detalle de
 * transporte. `contratos` los re-exporta para que el resto de la aplicación
 * los use sin tener que asomarse al dominio de este módulo.
 */
export const ROLES = ['ADMIN', 'ENCARGADO', 'VENDEDOR'] as const

export type Rol = (typeof ROLES)[number]

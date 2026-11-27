import type { Rol } from './roles'

/**
 * Qué puede hacer cada rol.
 *
 * Es una función pura y vive en el dominio para que la respuesta sea la misma
 * en el servidor y en la interfaz. Esconder un botón no es seguridad: la UI
 * consulta esto para no mostrar lo que no corresponde, y el servidor consulta
 * esto mismo para rechazarlo.
 */
export type Permiso =
  | 'ver_costos'
  | 'editar_precios'
  | 'importar_listas'
  | 'ajustar_stock'
  | 'vender'
  | 'anular_ventas'
  /** Anotar que falta algo para pedirle al proveedor. */
  | 'anotar_faltantes'
  /** Marcar un faltante como pedido o recibido, y borrarlo. */
  | 'gestionar_faltantes'
  | 'hacer_descuentos'
  | 'administrar_usuarios'
  | 'ver_reportes'

const PERMISOS_POR_ROL: Record<Rol, readonly Permiso[]> = {
  ADMIN: [
    'ver_costos',
    'editar_precios',
    'importar_listas',
    'ajustar_stock',
    'vender',
    'anular_ventas',
    'hacer_descuentos',
    'anotar_faltantes',
    'gestionar_faltantes',
    'administrar_usuarios',
    'ver_reportes',
  ],
  // El encargado maneja la mercadería y los precios, pero no las cuentas de usuario.
  ENCARGADO: [
    'ver_costos',
    'editar_precios',
    'importar_listas',
    'ajustar_stock',
    'vender',
    'anular_ventas',
    'hacer_descuentos',
    'anotar_faltantes',
    'gestionar_faltantes',
    'ver_reportes',
  ],
  // El vendedor atiende el mostrador. No ve costos: es la información más
  // sensible del negocio y no la necesita para vender.
  //
  // Sí puede anotar faltantes: es el que se entera de que algo se acabó,
  // porque se lo vino a pedir un cliente. Lo que no puede es decidir que ya
  // se pidió o que llegó, que es una decisión de quien compra.
  VENDEDOR: ['vender', 'anotar_faltantes'],
}

export function puede(rol: Rol, permiso: Permiso): boolean {
  return PERMISOS_POR_ROL[rol].includes(permiso)
}

export function permisosDe(rol: Rol): readonly Permiso[] {
  return PERMISOS_POR_ROL[rol]
}

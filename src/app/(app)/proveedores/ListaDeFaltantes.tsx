'use client'

import { useMemo } from 'react'
import { PantallaProveedores } from '@/modules/faltantes/ui/PantallaProveedores'
import type {
  EstadoFaltante,
  GrupoDeProveedor,
  ProveedorElegible,
} from '@/modules/faltantes/contratos'
import { anotarParaPedir, borrarDeLaLista, cambiarEstado } from './acciones'

/**
 * Punto de composición de la pantalla de proveedores.
 *
 * Acá se atan las Server Actions a la pantalla. La pantalla no las importa:
 * recibe funciones, así que se puede probar sin servidor y, el día que esto
 * tenga que andar offline, se cambia por otra cosa sin tocarla.
 */
export function ListaDeFaltantes({
  grupos,
  proveedores,
  puedeGestionar,
}: {
  grupos: GrupoDeProveedor[]
  proveedores: ProveedorElegible[]
  puedeGestionar: boolean
}) {
  const acciones = useMemo(
    () => ({
      anotar: anotarParaPedir,
      cambiarEstado: (id: string, estado: EstadoFaltante) => cambiarEstado({ id, estado }),
      borrar: (id: string) => borrarDeLaLista({ id }),
    }),
    [],
  )

  return (
    <PantallaProveedores
      grupos={grupos}
      proveedores={proveedores}
      puedeGestionar={puedeGestionar}
      acciones={acciones}
    />
  )
}

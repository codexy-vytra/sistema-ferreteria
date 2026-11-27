'use client'

import { Moon, Sun } from 'lucide-react'
import { useTema } from './tema'

/**
 * Un solo botón que alterna entre claro y oscuro.
 *
 * El icono muestra el tema que está puesto —un sol en claro, una luna en
 * oscuro— y cambia en el mismo lugar al apretarlo. Ocupa un tercio de lo que
 * ocupaban tres botones, que es espacio que en la barra de arriba vale.
 *
 * Al apretarlo, la preferencia pasa a ser explícita: antes del primer clic el
 * sistema sigue al del equipo, que es lo que casi siempre se quiere.
 */
export function SelectorTema() {
  const { aplicado, cambiar } = useTema()
  const esOscuro = aplicado === 'oscuro'
  const Icono = esOscuro ? Moon : Sun

  return (
    <button
      type="button"
      onClick={() => cambiar(esOscuro ? 'claro' : 'oscuro')}
      // Un icono solo no le dice nada a un lector de pantalla, y el título
      // anuncia lo que va a pasar, no lo que ya está.
      aria-label={esOscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      title={esOscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      className="grid size-9 cursor-pointer place-items-center rounded-lg border border-[var(--color-borde)] bg-[var(--color-superficie)] text-[var(--color-texto-suave)] transition-colors duration-150 hover:border-[var(--color-borde-fuerte)] hover:text-[var(--color-texto)]"
    >
      <Icono size={17} aria-hidden="true" />
    </button>
  )
}

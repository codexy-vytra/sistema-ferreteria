'use client'

import { useCallback, useSyncExternalStore } from 'react'

/**
 * Una preferencia guardada en el navegador de esta máquina.
 *
 * Se usa `useSyncExternalStore` y no un `useEffect` que lee y llama a
 * `setState`: ese patrón provoca un render de más en cada carga y, sobre todo,
 * deja un instante en el que la pantalla muestra el valor por defecto antes de
 * corregirse. Acá React lee el valor real desde el primer render del cliente.
 *
 * Como efecto secundario útil, los cambios se propagan entre pestañas: si
 * alguien tiene el sistema abierto dos veces en la misma PC, las dos quedan
 * iguales.
 *
 * Estas preferencias son por máquina a propósito. Las tres PC del mostrador
 * están en lugares distintos del local y no tienen por qué compartir ni el
 * tema ni el menú plegado.
 */

const EVENTO = 'ferreteria:preferencia'

function leer(clave: string, porDefecto: string): string {
  try {
    return localStorage.getItem(clave) ?? porDefecto
  } catch {
    // Modo privado o almacenamiento bloqueado: se usa el valor por defecto.
    return porDefecto
  }
}

function suscribir(alCambiar: () => void): () => void {
  // `storage` avisa de los cambios hechos en OTRAS pestañas; el evento propio
  // cubre los de esta, que el navegador no notifica.
  window.addEventListener('storage', alCambiar)
  window.addEventListener(EVENTO, alCambiar)
  return () => {
    window.removeEventListener('storage', alCambiar)
    window.removeEventListener(EVENTO, alCambiar)
  }
}

export function usePreferenciaLocal<T extends string>(
  clave: string,
  porDefecto: T,
): [T, (valor: T) => void] {
  const valor = useSyncExternalStore(
    suscribir,
    () => leer(clave, porDefecto),
    // En el servidor no hay almacenamiento: se renderiza el valor por defecto.
    () => porDefecto,
  ) as T

  const guardar = useCallback(
    (nuevo: T) => {
      try {
        localStorage.setItem(clave, nuevo)
      } catch {
        // Sin almacenamiento, el cambio no sobrevive a la recarga. No es
        // motivo para romper la pantalla.
      }
      window.dispatchEvent(new Event(EVENTO))
    },
    [clave],
  )

  return [valor, guardar]
}

/** Si el sistema operativo está en modo oscuro. Se actualiza solo. */
export function usePrefiereOscuro(): boolean {
  return useSyncExternalStore(
    (alCambiar) => {
      const consulta = window.matchMedia('(prefers-color-scheme: dark)')
      consulta.addEventListener('change', alCambiar)
      return () => consulta.removeEventListener('change', alCambiar)
    },
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => false,
  )
}

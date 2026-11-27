'use client'

import { createContext, useContext, useEffect } from 'react'
import { usePreferenciaLocal, usePrefiereOscuro } from './preferencia-local'

/**
 * Tema claro / oscuro.
 *
 * Son tres opciones y no dos: "seguir el sistema" es la que más gente quiere,
 * porque la pantalla del mostrador cambia sola de mañana a noche.
 */

export type Tema = 'claro' | 'oscuro' | 'sistema'
export type TemaAplicado = 'claro' | 'oscuro'

export const CLAVE_TEMA = 'ferreteria.tema'

/**
 * Script que corre ANTES de pintar, inyectado en el <head>.
 *
 * Sin esto hay un fogonazo blanco en cada carga: el servidor no sabe qué tema
 * eligió esta máquina, así que manda el claro y el cliente lo corrige recién
 * cuando React arranca. Leer la preferencia y fijar el atributo antes del
 * primer pintado evita ese parpadeo.
 */
export const SCRIPT_TEMA_INICIAL = `
(function () {
  try {
    var t = localStorage.getItem('${CLAVE_TEMA}') || 'sistema';
    var oscuro = t === 'oscuro' || (t === 'sistema' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  } catch (e) {
    document.documentElement.dataset.tema = 'claro';
  }
})();
`.trim()

interface ContextoTema {
  tema: Tema
  aplicado: TemaAplicado
  cambiar: (tema: Tema) => void
}

const Contexto = createContext<ContextoTema | null>(null)

export function ProveedorTema({ children }: { children: React.ReactNode }) {
  const [tema, cambiar] = usePreferenciaLocal<Tema>(CLAVE_TEMA, 'sistema')
  const prefiereOscuro = usePrefiereOscuro()

  const aplicado: TemaAplicado =
    tema === 'sistema' ? (prefiereOscuro ? 'oscuro' : 'claro') : tema

  // Único efecto, y del tipo que corresponde: sincronizar un sistema externo
  // (el DOM) con el estado de React. No llama a setState.
  useEffect(() => {
    document.documentElement.dataset['tema'] = aplicado
  }, [aplicado])

  return <Contexto.Provider value={{ tema, aplicado, cambiar }}>{children}</Contexto.Provider>
}

export function useTema(): ContextoTema {
  const contexto = useContext(Contexto)
  if (!contexto) throw new Error('useTema necesita estar dentro de <ProveedorTema>')
  return contexto
}

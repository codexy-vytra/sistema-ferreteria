'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { credencialesSchema, respuestaLoginSchema } from '@/modules/auth/contratos'

/**
 * Pantalla de ingreso.
 *
 * Pensada para el mostrador: el foco arranca en el usuario, se pasa con Enter
 * y el botón queda deshabilitado mientras se verifica, para que nadie mande
 * dos veces por impaciencia.
 */
export function FormularioLogin({ volverA }: { volverA: string }) {
  const router = useRouter()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    setError(null)

    const credenciales = credencialesSchema.safeParse({ usuario, password })
    if (!credenciales.success) {
      setError(credenciales.error.issues[0]?.message ?? 'Revisá los datos')
      return
    }

    setEnviando(true)
    try {
      const respuesta = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credenciales.data),
      })
      const datos = respuestaLoginSchema.safeParse(await respuesta.json().catch(() => null))

      if (!datos.success) {
        setError('El servidor respondió algo inesperado. Probá de nuevo.')
        return
      }
      if (!datos.data.ok) {
        setError(datos.data.error)
        return
      }

      router.replace(volverA)
      router.refresh()
    } catch {
      setError('No se pudo conectar. Revisá la conexión e intentá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="flex w-full max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="usuario" className="text-sm font-medium">
          Usuario
        </label>
        <input
          id="usuario"
          name="usuario"
          // El teclado del celular no debería ofrecer mayúscula ni corregir un
          // nombre de usuario.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          autoFocus
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          className="h-11 rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-base outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-11 rounded-lg border border-[var(--color-borde)] bg-[var(--color-fondo)] px-3 text-base outline-none transition-colors duration-150 focus:border-[var(--color-acento)]"
        />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-[var(--color-error)]/40 bg-[var(--color-error)]/10 px-3 py-2 text-sm text-[var(--color-error)]"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="h-11 cursor-pointer rounded-lg bg-[var(--color-acento)] px-4 text-base font-medium text-[var(--color-sobre-acento)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {enviando ? 'Verificando…' : 'Entrar'}
      </button>
    </form>
  )
}

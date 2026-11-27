import { describe, expect, it, vi } from 'vitest'
import { CredencialesInvalidasError, UsuarioInactivoError } from '../domain/errores'
import { iniciarSesion } from './iniciar-sesion'
import type { Hasher, RepoUsuarios, Tokens, UsuarioGuardado } from './puertos'

const usuarioDePrueba: UsuarioGuardado = {
  id: 'u1',
  usuario: 'admin',
  nombre: 'Mi Ferretería',
  rol: 'ADMIN',
  passwordHash: 'hash-correcto',
  activo: true,
}

function armarDeps(usuario: UsuarioGuardado | null, passwordValida = true) {
  const registrarAcceso = vi.fn(async () => {})
  const verificar = vi.fn(async (_p: string, hash: string) => passwordValida && hash === 'hash-correcto')

  const repo: RepoUsuarios = {
    porNombreDeUsuario: async () => usuario,
    registrarAcceso,
  }
  const hasher: Hasher = { verificar, hashear: async (p) => `hash:${p}` }
  const tokens: Tokens = {
    firmar: async (s) => `token:${s.id}`,
    verificar: async () => null,
  }
  return { deps: { repo, hasher, tokens }, registrarAcceso, verificar }
}

const credenciales = { usuario: 'admin', password: 'la-correcta' }

describe('iniciarSesion', () => {
  it('devuelve el token y los datos de la sesión', async () => {
    const { deps } = armarDeps(usuarioDePrueba)

    const r = await iniciarSesion(credenciales, deps)

    expect(r.token).toBe('token:u1')
    expect(r.sesion).toEqual({
      id: 'u1',
      usuario: 'admin',
      nombre: 'Mi Ferretería',
      rol: 'ADMIN',
    })
  })

  it('registra el acceso', async () => {
    const { deps, registrarAcceso } = armarDeps(usuarioDePrueba)
    await iniciarSesion(credenciales, deps)
    expect(registrarAcceso).toHaveBeenCalledWith('u1')
  })

  it('rechaza una contraseña incorrecta', async () => {
    const { deps } = armarDeps(usuarioDePrueba, false)
    await expect(iniciarSesion(credenciales, deps)).rejects.toThrow(CredencialesInvalidasError)
  })

  it('rechaza un usuario inexistente', async () => {
    const { deps } = armarDeps(null)
    await expect(iniciarSesion(credenciales, deps)).rejects.toThrow(CredencialesInvalidasError)
  })

  it('da el mismo mensaje para usuario inexistente y contraseña incorrecta', async () => {
    // Si los mensajes difirieran, probando de a uno se podría averiguar qué
    // usuarios existen.
    const sinUsuario = armarDeps(null)
    const malaPassword = armarDeps(usuarioDePrueba, false)

    const a = await iniciarSesion(credenciales, sinUsuario.deps).catch((e: Error) => e.message)
    const b = await iniciarSesion(credenciales, malaPassword.deps).catch((e: Error) => e.message)

    expect(a).toBe(b)
  })

  it('verifica un hash igual aunque el usuario no exista, para no delatarlo por el tiempo', async () => {
    // Sin esto, un usuario inexistente responde en 1 ms y uno real en 100 ms,
    // y esa diferencia alcanza para enumerar usuarios.
    const { deps, verificar } = armarDeps(null)
    await iniciarSesion(credenciales, deps).catch(() => {})
    expect(verificar).toHaveBeenCalledOnce()
  })

  it('rechaza un usuario dado de baja, pero recién después de validar la contraseña', async () => {
    const { deps, verificar } = armarDeps({ ...usuarioDePrueba, activo: false })
    await expect(iniciarSesion(credenciales, deps)).rejects.toThrow(UsuarioInactivoError)
    expect(verificar).toHaveBeenCalledOnce()
  })

  it('a un usuario de baja con la contraseña mal no le avisa que existe', async () => {
    const { deps } = armarDeps({ ...usuarioDePrueba, activo: false }, false)
    await expect(iniciarSesion(credenciales, deps)).rejects.toThrow(CredencialesInvalidasError)
  })

  it('no registra el acceso si el ingreso falla', async () => {
    const { deps, registrarAcceso } = armarDeps(usuarioDePrueba, false)
    await iniciarSesion(credenciales, deps).catch(() => {})
    expect(registrarAcceso).not.toHaveBeenCalled()
  })
})

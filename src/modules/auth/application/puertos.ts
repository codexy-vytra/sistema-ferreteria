import type { Rol, SesionUsuario } from '@/modules/auth/contratos'

export interface UsuarioGuardado {
  id: string
  usuario: string
  nombre: string
  rol: Rol
  passwordHash: string
  activo: boolean
}

export interface RepoUsuarios {
  porNombreDeUsuario(usuario: string): Promise<UsuarioGuardado | null>
  registrarAcceso(id: string): Promise<void>
}

export interface Hasher {
  verificar(password: string, hash: string): Promise<boolean>
  hashear(password: string): Promise<string>
}

export interface Tokens {
  firmar(sesion: SesionUsuario): Promise<string>
  verificar(token: string): Promise<SesionUsuario | null>
}

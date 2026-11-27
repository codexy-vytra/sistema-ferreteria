/**
 * Errores de autenticación.
 *
 * `CredencialesInvalidasError` no distingue entre "ese usuario no existe" y
 * "la contraseña está mal" a propósito: decir cuál de las dos falló le regala
 * a quien prueba al azar la mitad del trabajo.
 */
export class CredencialesInvalidasError extends Error {
  constructor() {
    super('Usuario o contraseña incorrectos')
    this.name = 'CredencialesInvalidasError'
  }
}

export class UsuarioInactivoError extends Error {
  constructor() {
    super('Tu usuario está dado de baja. Hablá con el administrador.')
    this.name = 'UsuarioInactivoError'
  }
}

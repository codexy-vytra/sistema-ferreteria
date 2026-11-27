# Seguridad

## Reportar una vulnerabilidad

No abras un issue público. Usá **Security → Report a vulnerability** en este
repositorio (aviso privado de GitHub) y contá cómo reproducirla.

## Qué hace el sistema

- Contraseñas con bcrypt; el login tarda lo mismo exista o no el usuario.
- Sesión en un JWT firmado (HS256) dentro de una cookie `httpOnly`, `sameSite=lax`
  y `secure` en producción. `AUTH_SECRET` exige 32 caracteres o más.
- Cada acción del servidor y cada ruta de API vuelve a leer la sesión y chequea
  el permiso del rol: el middleware es la primera barrera, no la única.
- La redirección después del login sólo acepta rutas internas.
- Ningún secreto vive en el repositorio: todo va por variables de entorno.

## Limitaciones conocidas

- **El login no limita los intentos.** Si lo publicás en internet, poné un límite
  de pedidos a `/api/auth/login` en el proxy o en el firewall de la plataforma
  (por ejemplo, Vercel Firewall).
- Cerrar sesión borra la cookie, pero un token copiado sigue valiendo hasta que
  vence (12 h).

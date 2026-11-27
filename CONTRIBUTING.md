# Cómo se trabaja en este repositorio

## Ramas

`main` es **producción**: lo que está en `main` es lo que corre en el mostrador.
No se commitea nunca directo ahí.

```
main ──●────────────●───────────●──→  producción (deploy automático)
        \          /             \
         ●──●──●──●               ●──●──→  rama de trabajo
```

Nombres de rama, por lo que hace el cambio:

| Prefijo | Para qué | Ejemplo |
|---|---|---|
| `fase-N-` | Una fase del plan | `fase-1-busqueda-precios` |
| `fix-` | Arreglar algo que está roto | `fix-stock-negativo-en-anulacion` |
| `datos-` | Importaciones y correcciones de catálogo | `datos-lista-fischer-marzo` |
| `infra-` | Herramientas, CI, despliegue | `infra-backups-automaticos` |

## El ciclo

```bash
git switch main && git pull           # partir de lo último
git switch -c fase-1-busqueda-precios # rama nueva

# ... trabajar, commitear de a cambios coherentes ...

pnpm verificar                        # typecheck + lint + tests, antes de subir
git push -u origin fase-1-busqueda-precios
gh pr create --fill                   # abrir el pull request
```

Cuando CI pase en verde, se mergea con **squash**: cada funcionalidad entra a
`main` como un solo commit, y el historial de `main` se puede leer como una
lista de cambios reales.

### El push directo a main está bloqueado

No por disciplina: hay un hook en `.githooks/pre-push` que lo rechaza. Se activa
solo al correr `pnpm install` (el script `prepare` apunta `core.hooksPath` a esa
carpeta), así que también vale en un clon nuevo.

La protección del lado de GitHub necesita plan Pro en repositorios privados. Si
alguna vez se pasa a Pro, conviene además activar el *ruleset* en el servidor;
el hook es la red mientras tanto.

Para una emergencia real: `git push --no-verify`. Debería ser raro y quedar
explicado en el commit.

## Commits

El mensaje explica **por qué**, no qué líneas cambiaron — eso ya lo dice el
diff. Primera línea corta y en infinitivo o imperativo; después, el contexto que
no se deduce del código.

Vale la pena dejar escrito:

- el problema real que se estaba resolviendo;
- lo que se descartó y por qué;
- lo que se verificó, y cómo.

Todo en español, como el resto del proyecto.

## Antes de abrir el pull request

```bash
pnpm verificar
```

Corre lo mismo que CI: typecheck, lint (incluidas las reglas de capas) y los
tests. Si falla acá, va a fallar allá.

Para los tests de integración hacen falta las dos bases locales levantadas:

```bash
pnpm db:dev:bg     # desarrollo
pnpm db:dev:test   # tests
```

## Migraciones

Lo que no se negocia:

- una migración aplicada **no se edita nunca**: se corrige con una nueva;
- **expand/contract** para cualquier cambio sobre una columna en uso;
- en producción, `pnpm db:deploy` corre **antes** del deploy, nunca dentro del
  build.

## Qué no entra al repositorio

- `.env` y cualquier credencial real. Las contraseñas van por variables de
  entorno: en `.env` local y en Vercel para producción. Una contraseña
  commiteada queda en el historial para siempre, aunque después se borre la
  línea.
- El cliente generado de Prisma (`generated/`), que se arma con `pnpm db:generate`.

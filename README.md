# Sistema Ferretería

Sistema de gestión de código abierto para ferreterías y comercios de mostrador:
búsqueda de precios, control de stock y registro de ventas. Pensado para el
mostrador: el vendedor tipea media palabra y ve el precio al instante, con un
cliente enfrente.

- **Varias PCs en simultáneo**, con los precios sincronizados en segundos.
- **Miles de artículos**, con la búsqueda corriendo en el navegador (sin esperar al servidor).
- **Funciona sin internet** para consultar precios y cerrar ventas; se sincroniza al volver.
- Precios por **costo + margen**, fórmulas por proveedor, precios en dólares, precios por cantidad (por 10, por caja, por kilo), devoluciones y lista de faltantes.

Hecho con Next.js, React, Prisma y Postgres. El repositorio **no trae datos**:
cada comercio carga su propio catálogo.

## Arrancar en local

Hace falta Node 22+ y pnpm.

```bash
pnpm install
```

Levantar las bases de datos locales (son Postgres reales que corren en tu
máquina, no hace falta instalar nada ni tener cuenta en la nube). Son **dos
instancias**: una para trabajar y otra para los tests, que vacían las tablas:

```bash
pnpm db:dev:bg     # base de desarrollo
pnpm db:dev:test   # base de los tests
```

Copiar `.env.example` a `.env` y poner las URLs que imprime cada comando.
Después:

```bash
pnpm db:deploy   # crea las tablas
pnpm db:seed     # usuario administrador, categorias y regla de precios inicial
pnpm dev         # http://localhost:3000
```

## Cargar tu catálogo

Prepará un Excel (.xlsx) o un CSV con una fila de encabezados. Sólo `codigo` y
`nombre` son obligatorios; el resto es opcional:

`codigo, nombre, categoria, subcategoria, marca, medida, unidad, codigo_barras, costo, margen, precio, stock, stock_minimo`

Hay un ejemplo en [`ejemplos/catalogo-ejemplo.csv`](ejemplos/catalogo-ejemplo.csv).

```bash
pnpm importar:catalogo "mi-lista.xlsx"            # muestra qué va a hacer, sin tocar nada
pnpm importar:catalogo "mi-lista.xlsx" --aplicar  # carga los artículos
```

El artículo se identifica por el código: volver a subir el archivo actualiza
en vez de duplicar. El precio de contado sale de `costo` y `margen` (%); si no
hay margen, se toma `precio` tal cual.

Para corregir todo junto lo que ya está cargado (nombres, categorías, orden,
colores, márgenes) existe el par:

```bash
pnpm exportar:lista                          # baja la lista a docs/lista.xlsx
pnpm importar:lista docs/lista.xlsx --aplicar  # la vuelve a subir
```

El usuario administrador lo crea el seed a partir de `ADMIN_USUARIO` y
`ADMIN_PASSWORD`. **La contraseña nunca se escribe en el repositorio**: va en
`.env` para local (que está ignorado por git) y en las variables de entorno de
Vercel para producción. Sin `ADMIN_PASSWORD`, el seed se niega a correr en
producción.

## Verificar

```bash
pnpm verificar        # typecheck + lint + todos los tests (es lo que corre CI)
pnpm test:unit        # solo el dominio: segundos, sin base de datos
pnpm test:integracion # necesita `pnpm db:dev:test` andando
```

## Estado

| Fase | Qué entrega | Estado |
|---|---|---|
| 0 | Cimientos: stack, base de datos, reglas de arquitectura, manejo de dinero | ✅ |
| 1 | Buscar un precio: login, catálogo, búsqueda instantánea | ✅ |
| 2 | Offline: PWA, caché del catálogo, sincronización | pendiente |
| 3 | Vender: carrito, atajos de teclado, cobro | pendiente |
| 4 | Stock: movimientos, alertas de mínimo, ajustes | pendiente |
| 5 | Ventas offline: cola e idempotencia | pendiente |
| 6 | Precios e importación de listas de proveedores | pendiente |
| 7 | Clientes y cuenta corriente | pendiente |
| 8 | Reportes, auditoría y cierre de caja | pendiente |

Las convenciones de código y el flujo de ramas están en [CONTRIBUTING.md](CONTRIBUTING.md).
Los aportes son bienvenidos.

## Despliegue


Vercel con el repositorio conectado: lo que entra a `main` se despliega solo, y
cada pull request genera su propio preview. El flujo de ramas está en
[CONTRIBUTING.md](CONTRIBUTING.md) — a `main` no se commitea directo, hay un
hook que lo impide.

Base de datos: Postgres en Neon. Un catálogo de unos 8.000 artículos ocupa
cerca de 13 MB, dentro del plan gratuito.

Variables necesarias:

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión **pooled** de Neon (con `-pooler` en el host). La usa la app. |
| `DIRECT_DATABASE_URL` | Conexión **directa**. La usan las migraciones. |
| `AUTH_SECRET` | Firma de los JWT. Generar con `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |

Las migraciones corren con `pnpm db:deploy` **antes** del deploy, nunca dentro
del build.

> `TZ` no se puede definir en Vercel: es un nombre reservado y producción corre
> en UTC. Las fechas se convierten siempre de forma explícita con `date-fns-tz`.

## Licencia

MIT. Ver [LICENSE](LICENSE).

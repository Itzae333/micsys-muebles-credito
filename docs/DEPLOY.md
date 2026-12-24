# Despliegue de Abonix (Railway + Vercel)

Topología: **Postgres y API en Railway**, **web en Vercel**. Son dos servicios en Railway (base de datos y API) y un proyecto en Vercel.

## Orden

1. Subir el código a GitHub.
2. Railway: base de datos → API (con variables) → dominio público de la API.
3. Vercel: proyecto con `NEXT_PUBLIC_API_URL` apuntando a la API.
4. Railway: poner `FRONTEND_URL` con la URL de Vercel y redesplegar la API.
5. Verificar (sección al final).

## 1. GitHub

Remoto configurado: `Itzae333/micsys-muebles-credito`. Hacer commit y push de `main`. `apps/api/.env` está ignorado por git (no se sube).

## 2. Railway

1. **New Project → Deploy PostgreSQL.** Se crea el servicio de base de datos.
2. **New → GitHub Repo →** este repo. Será el servicio de la API. La configuración de build, migraciones, arranque y healthcheck está en [`railway.json`](../railway.json) (raíz del repo); no hay que escribirla a mano.
3. En el servicio de la API → **Variables**:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | Referencia al Postgres: `${{Postgres.DATABASE_URL}}` (el nombre del servicio puede variar) |
| `JWT_SECRET` | Aleatorio y largo: `openssl rand -hex 48` (distinto al de desarrollo) |
| `ADMIN_KEY` | Aleatorio, mínimo 12 caracteres: `openssl rand -hex 24`. Es la llave de `/plataforma` |
| `FRONTEND_URL` | URL de Vercel, sin `/` final (se completa en el paso 4) |
| `NODE_ENV` | `production` |
| `JWT_EXPIRES_IN` | Opcional. Por defecto 3650d |

   `PORT` lo pone Railway; no lo definas.
4. **Settings → Networking → Generate Domain** para tener la URL pública de la API (por ejemplo `https://abonix-api.up.railway.app`).
5. En cada despliegue Railway corre, antes de arrancar: `migrate:deploy` (aplica migraciones pendientes) y `seed:prod` (crea los planes Básico y Pro si no existen; no pisa los precios que ya cambiaste).

## 3. Vercel

1. **Add New → Project →** importar el repo.
2. **Root Directory:** `apps/web`. Activa "Include source files outside of the Root Directory". Los comandos de instalación y build están en [`apps/web/vercel.json`](../apps/web/vercel.json).
3. **Environment Variables:** `NEXT_PUBLIC_API_URL` = `https://<dominio-api>/api/v1`. Se incorpora al construir: si la cambias, hay que redesplegar.
4. Deploy. Anota la URL (por ejemplo `https://abonix.vercel.app`).

## 4. Cerrar el círculo

En Railway, pon `FRONTEND_URL` con la URL exacta de Vercel (sin `/` final) y redespliega la API. Si no coincide, el navegador bloquea las llamadas por CORS.

CORS admite **un solo origen**. Las URL de vista previa de Vercel (por rama) no funcionarán contra la API; usa el dominio de producción.

## 5. Verificar

- `https://<dominio-api>/api/v1/health` responde `{"ok":true,...}`.
- Abrir la web, crear una cuenta en "Prueba 14 días gratis" y registrar un cliente.
- `/plataforma` en la web: pedir la `ADMIN_KEY`; deben aparecer los planes y la empresa creada.
- Instalar la PWA en un celular (HTTPS, ya incluido) y probar un cobro con el modo avión activado y luego volver a conectar.

## Antes de abrir a clientes

- **Precios de los planes:** Básico $299 y Pro $699 son provisionales. Cámbialos en `/plataforma` → Planes.
- **Respaldos de Postgres:** aquí vive el dinero de los clientes. Activa los respaldos en Railway antes de usarlo en serio.
- **Contrato y pagaré:** son una plantilla general; que los revise un abogado.
- **Dominio propio** (opcional): agrégalo en Vercel (web) y en Railway (API, por ejemplo `api.tudominio.com`); actualiza `NEXT_PUBLIC_API_URL` y `FRONTEND_URL`.
- Rotar `JWT_SECRET` cierra todas las sesiones; `ADMIN_KEY` se puede cambiar sin afectar a los usuarios.

## Notas

- Node 20 (`.nvmrc`). El gestor es pnpm (`packageManager` en el `package.json` raíz).
- **Sin verificar:** esta configuración no se ha probado en Railway ni en Vercel todavía. El punto más probable de ajuste en el primer despliegue es que el builder de Railway no detecte pnpm 10 (si pasa, usa Railpack o un Dockerfile) o el comando de build de Vercel dentro del monorepo.
- Las migraciones nuevas se aplican solas en cada despliegue. Para ver o corregir datos a mano: Railway → Postgres → Data.

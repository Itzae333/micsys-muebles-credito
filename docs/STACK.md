# Stack

Igual que `micsys-erp-grupometalicoemf`, con menos piezas.

| Capa | Tecnología |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| API | NestJS 11, Passport JWT, argon2, Throttler, Helmet |
| Base de datos | PostgreSQL 15 + Prisma 5 |
| Validación | zod compartido (`@muebles/shared`) en API y web |
| Web | Next.js 14 (App Router), React 18, Tailwind 3, TanStack Query |
| Offline | PWA (`@ducanh2912/next-pwa`) + IndexedDB (Dexie) para la cola de cobros |
| Pruebas | Vitest (unitarias), `apps/api/test/smoke.mjs` (punta a punta) |

## Decisiones

- **Multi-tenant por columna** (`negocioId`), no por esquema: simple de operar y migrar.
- **Sesión:** un solo token JWT con `tokenVersion`; "cerrar todas las sesiones", desactivar o cambiar contraseña lo invalidan.
- **Una sola fuente de `.env`:** `apps/api/.env`; los scripts de `packages/database` lo leen con `dotenv-cli`.
- **Lógica de crédito en `shared`:** el web la usa para la vista previa del calendario y el API para calcularlo de verdad, así nunca divergen.
- **Offline:** los cobros se guardan en IndexedDB con un `idCliente` (UUID). El API es idempotente por ese id, así que reintentar es seguro.

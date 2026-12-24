# micsys-muebles-credito

Monorepo pnpm + Turborepo (api NestJS, web Next.js PWA, database Prisma, shared zod). Ver `docs/DOMINIO.md`.

## Reglas
- Todo query operativo se filtra por `negocioId` (multi-tenant).
- Dinero en `Decimal`, nunca `Float`.
- Los abonos capturados offline llevan `idCliente` (idempotencia).
- No hagas commit ni push; el usuario los hace tras revisar el diff.

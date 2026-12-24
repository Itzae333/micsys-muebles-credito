# Abonix — ventas a crédito para mueblerías

> Repo: `micsys-muebles-credito`. Marca y activos en `apps/web/public/brand` (origen: carpeta `Branding`).

Sistema por membresía (SaaS multi-negocio) para mueblerías que **venden a crédito y cobran en ruta**
(pagos semanales, quincenales o mensuales). Vendedores y cobradores registran cada venta y cada abono
—**quién pagó, quién lo recibió y cuánto**— y el dueño ve ventas, cobranza, cartera vencida, cortes de caja
y comisiones.

Misma estructura que `micsys-erp-grupometalicoemf`: monorepo pnpm + Turborepo.

| Ruta | Contenido |
|---|---|
| `apps/api` | NestJS 11 + Prisma — API REST `/api/v1` |
| `apps/web` | Next.js 14 PWA (el cobrador captura sin internet y se sincroniza solo) |
| `packages/database` | Schema Prisma, migraciones, seed de planes |
| `packages/shared` | Esquemas zod y lógica de crédito (cuotas, aplicación de pagos) usada por API y web |
| `docs/` | Dominio, stack, fases y despliegue |

## Arranque rápido

Requisitos: Node ≥ 18.17, pnpm ≥ 9, Docker.

```bash
pnpm install
docker compose up -d                       # Postgres en :5434
cp apps/api/.env.example apps/api/.env     # y edita JWT_SECRET / ADMIN_KEY
cp apps/web/.env.example apps/web/.env.local
pnpm db:generate
pnpm --filter @muebles/shared build
pnpm db:migrate                            # aplica migraciones
pnpm db:seed                               # planes (Básico / Pro)
pnpm seed:demo                             # negocio de demostración con ventas, cobros y un corte
pnpm dev                                   # web http://localhost:3000 · api http://localhost:3001
```

### Cuentas de demostración (contraseña `demo1234`)

| Correo | Rol | Qué ve |
|---|---|---|
| `dueno@demo.com` | Dueño | Todo: resumen, cartera, cortes, comisiones, usuarios, membresía |
| `vendedor@demo.com` | Vendedor | Sus ventas, clientes, comisiones |
| `cobrador@demo.com` | Cobrador | Su ruta de cobranza, cobros, cortes, comisiones |
| `mixto@demo.com` | Vendedor y cobrador | Ambos flujos |

Panel de la plataforma (quien vende las membresías): `http://localhost:3000/plataforma`, con la `ADMIN_KEY` del `.env` del API.

## Qué hace

- **Ventas a crédito:** productos con costo / precio contado / precio crédito (p. ej. costo $1,000 → crédito $4,000), enganche, N pagos, calendario de cuotas automático.
- **Cobranza en ruta:** lista por cobrador ordenada por atraso, botón de cobro con *quién pagó*, ubicación GPS, mapa y llamada. **Funciona sin internet** y no duplica cobros al sincronizar.
- **Cotizaciones:** el vendedor arma una cotización (cliente o prospecto) con simulación del plan en vivo, la imprime o la manda por WhatsApp y, si el cliente acepta, la convierte en venta con un clic (descuenta stock y genera el calendario). Tienen vigencia.
- **Entregas:** cada venta queda *por entregar* hasta que se marca la entrega (quién y cuándo); se puede filtrar.
- **Contrato y pagaré** imprimibles por venta (formato general; revísalo con un abogado).
- **Recibos** imprimibles / compartibles con folio por negocio.
- **Cortes de caja (rendición):** el cobrador/vendedor entrega lo cobrado; se compara contra lo registrado y queda la diferencia.
- **Comisiones:** por venta (vendedor) y por cada cobro (cobrador), en **porcentaje o monto fijo**, con regla por negocio y override por persona; se marcan como pagadas.
- **Gastos:** gasolina, casetas, viáticos… los registra cada cobrador/vendedor; el dueño los aprueba y se **descuentan automáticamente del dinero a entregar** en el corte.
- **Reportes del dueño:** vendido, cobrado vs esperado, cartera y antigüedad de saldos, ranking de vendedores y cobradores, cobranza por día.
- **Plataforma (`/plataforma`, con `ADMIN_KEY`):** da de alta empresas con su dueño, plan y periodo de prueba o pagado; ve los usuarios de cada empresa (desactivar / nueva contraseña); registra pagos de membresía, suspende o reactiva, y administra el catálogo de planes y sus límites.
- **Membresías:** planes con límites (usuarios, clientes, ventas/mes), 14 días de prueba, modo solo lectura al vencer, pagos registrados desde el panel de plataforma.

## Pruebas

```bash
pnpm test                                  # unitarias (lógica de crédito, zona horaria)
pnpm --filter @muebles/api smoke           # punta a punta contra un API corriendo con el demo
```

## Comandos útiles

`pnpm lint` · `pnpm typecheck` · `pnpm build` · `pnpm db:studio` · `pnpm db:migrate`

Más detalle en [docs/DOMINIO.md](docs/DOMINIO.md), [docs/STACK.md](docs/STACK.md), [docs/DEPLOY.md](docs/DEPLOY.md) y [ROADMAP.md](ROADMAP.md).

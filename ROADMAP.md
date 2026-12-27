# Roadmap

Estado de las fases planeadas.

| # | Fase | Estado |
|---|---|---|
| 1 | **Fundación** — auth JWT, multi-tenant por `negocioId`, roles, planes y membresías | ✅ |
| 2 | **Catálogo** — productos con costo, precio contado, precio crédito y stock | ✅ |
| 3 | **Clientes y rutas** — domicilio con ubicación, aval, rutas asignadas a cobrador | ✅ |
| 4 | **Ventas a crédito** — enganche, calendario de cuotas, cancelación/recuperación | ✅ |
| 5 | **Cobranza** — abonos (quién pagó / quién cobró), recibos, captura offline, anulación, cortes de caja | ✅ |
| 6 | **Comisiones** — por venta y por cobro, pago de comisiones | ✅ |
| 7 | **Reportes del dueño** — vendido, cobrado vs esperado, cartera vencida, rankings | ✅ |
| 8 | **Membresías** — planes con límites, prueba de 14 días, solo lectura al vencer, panel de plataforma | ✅ (cobro manual) |
| 9 | **Cotizaciones, entregas y contrato** — cotizador/simulador, conversión a venta, entrega de mercancía, contrato y pagaré imprimibles | ✅ |
| 10 | **Comisiones fijas, gastos, panel de plataforma y marca Abonix** — comisión por % o monto, gastos que se descuentan en el corte, alta de empresas, usuarios y planes, branding | ✅ |
| 11 | **Móvil y firma en pantalla** — diseño responsivo (barra inferior, tablas como tarjetas), firma del cliente en cobros y ventas con huella SHA-256 | ✅ |
| 12 | **Corte con reembolso y ubicación exacta** — si los gastos superan lo cobrado la empresa reembolsa (o difiere); pin en mapa (Leaflet/OpenStreetMap) y "Cómo llegar" | ✅ |
| 13 | **Inventario** — lista de surtido, recepción en bodega, entrada directa, ajustes y bitácora; el costo solo lo ven dueño y administrador | ✅ |

## Siguientes pasos sugeridos

- Apartados con anticipo. Catálogo de proveedores y cuentas por pagar (hoy el proveedor es solo texto en la lista de surtido).
- Costo promedio ponderado (hoy el costo del producto es el del último lote recibido).
- Revisión legal del contrato y pagaré con un abogado (el formato incluido es general).
- Cobro automático de la suscripción (Stripe / Mercado Pago) con webhook que extienda `vigenteHasta`.
- Recargos por atraso y descuento por pronto pago.
- Recordatorios de pago por WhatsApp/SMS.
- Confirmación del cliente con código (WhatsApp/SMS) y fotos de INE/domicilio (requiere almacenamiento de archivos).
- Iconos PNG de la PWA y marca definitiva.
- Ficha de visita/promesa de pago para el cobrador.
- Exportar a Excel (cartera, comisiones, cortes).
- Pruebas end-to-end del web con Playwright.

# Dominio

## Conceptos

- **Negocio (tenant):** cada mueblería. Todo registro operativo lleva `negocioId` y todo query se filtra por él.
- **Venta a crédito:** un mueble con costo $1,000 se financia, por ejemplo, en $4,000. `Venta.total` es el precio a crédito, `costoTotal` la mercancía al momento de vender (para el margen).
- **Cuota:** calendario esperado (una por semana/quincena/mes). La última absorbe el residuo para sumar exacto.
- **Abono:** dinero realmente recibido. Guarda `pagadoPor` (quien entregó el dinero) y `cobradoPorId` (usuario que lo recibió).
- **Enganche:** se registra como un `Abono` de tipo `ENGANCHE` del vendedor; no se aplica a cuotas y entra a su corte.
- **Saldo:** `Venta.saldo` = suma de lo que falta de las cuotas. Se actualiza dentro de la misma transacción que el abono.
- **Rendición (corte):** el administrador recibe el dinero de un cobrador; se compara `montoRegistrado` vs `montoEntregado` y queda la `diferencia`. Los abonos incluidos ya no se pueden anular.
- **Comisión:** `VENTA` (vendedor, sobre el total vendido) o `COBRO` (quien cobra, sobre cada abono). % del usuario, o el del negocio si no tiene. Dueño/administrador no generan comisión salvo que tengan % propio.

## Cotizaciones y entregas

- **Cotización:** propuesta de venta a crédito con folio propio. Puede ser para un cliente registrado o un *prospecto* (nombre y teléfono). No mueve stock, no genera cobros ni comisiones.
- Estados: `VIGENTE`, `CONVERTIDA`, `CANCELADA`; *vencida* se calcula cuando pasa `vigenteHasta` (por defecto 7 días). Una cotización vencida no se convierte.
- **Convertir:** crea la venta con los mismos datos (reusa `VentasService.crear`: valida stock, descuenta, genera cuotas, enganche y comisión). Un prospecto debe elegir un cliente registrado al convertir. Se reclama primero la cotización para que dos conversiones simultáneas no generen dos ventas.
- Un vendedor solo ve sus cotizaciones; dueño y admin ven todas.
- **Entrega:** `Venta.entregadaEn` nulo = pendiente de entregar. Se marca una sola vez, con nota opcional.
- **Contrato y pagaré:** páginas imprimibles generadas con los datos de la venta; son un formato general, no asesoría legal.

## Comisiones: porcentaje o monto fijo

- Por **venta** (vendedor) y por **cada cobro** registrado (cobrador). Cada una puede ser un % del monto o un **monto fijo** (p. ej. $10 por cobro, $200 por venta).
- Se resuelve así: regla de la persona (monto fijo > porcentaje) → si no tiene, la del negocio → dueño y administradores sin regla propia no generan comisión.
- El dueño fija la regla del negocio en *Comisiones*; la regla por persona se edita en *Usuarios*. Cada comisión guarda cómo se calculó (`esFijo`, `porcentaje`).

## Gastos y corte de caja

- Cualquier usuario registra un gasto (gasolina, casetas, viáticos, mantenimiento, otro). Queda **por aprobar**; los del dueño/administrador nacen aprobados. El dueño aprueba o rechaza (con motivo).
- En el corte: **a entregar = cobrado − gastos aprobados** de esa persona. La diferencia se mide contra ese monto. Los gastos sin aprobar no se descuentan (se avisa en pantalla).
- Un gasto incluido en un corte ya no se puede borrar.

### Corte con saldo negativo (reembolso)

Si los gastos aprobados superan lo cobrado, `aEntregar` es negativo: **la empresa le debe a la persona**. Quien solo tiene gastos aprobados (sin cobros) también aparece en los cortes pendientes. Al cerrar hay que elegir `modo`:
- `REEMBOLSAR`: la empresa paga; `Rendicion.reembolso = true` y `montoEntregado` es lo que se le pagó.
- `DIFERIR`: se cierran los cobros y solo los gastos (del más antiguo al más nuevo) que caben en lo cobrado; el resto sigue pendiente para el siguiente corte.

`diferencia` siempre es "a favor de la empresa" si es positiva (sobra dinero, o se pagó de menos en un reembolso).

## Inventario

Las existencias solo cambian por `moverStock` (`apps/api/src/inventario/movimientos.ts`), que además deja un renglón en `MovimientoInventario` (tipo ENTRADA / AJUSTE / VENTA / DEVOLUCION / ENTREGA, cantidad con signo, stock resultante, quién y cuándo). Venta y cancelación/recuperación de venta ya lo usan; editar el stock de un producto a mano queda como AJUSTE. La entrega física al cliente deja un movimiento ENTREGA (cantidad 0, ligado a la venta y al cliente). La bitácora es solo de inserción (no hay API para editar o borrar) y `moverStock` rechaza cualquier movimiento que deje el stock en negativo, así que la suma de movimientos de un producto siempre cuadra con su stock. Filtros y CSV en Inventario → Movimientos.
- **Lista de surtido** (`Compra` en BORRADOR): lo que el dueño piensa comprar; no mueve el stock. Se puede armar con los productos de poco stock (`/inventario/sugerido`).
- **Recepción** (`POST /compras/:id/recibir`): lo que de verdad llegó (puede ser menos o más, o incluir productos no listados) y el costo del lote. Se reclama BORRADOR→RECIBIDA antes de sumar, así no se suma dos veces. El costo del producto pasa a ser el del último lote.
- **Entrada directa** (`POST /inventario/entrada`): lo mismo sin lista previa.
- **Ajuste** (`POST /inventario/ajuste`): conteo físico con motivo obligatorio.
- Todo es solo de DUENO/ADMIN. `OcultarCostoInterceptor` quita `costo` y `costoTotal` de cualquier respuesta a vendedores y cobradores.

## Ubicación de clientes

`Cliente.lat/lng` es el pin exacto. Se fija con GPS en la puerta, buscando la dirección (OpenStreetMap/Nominatim, solo al pulsar "Buscar": envía ese texto a un tercero) o moviendo el pin. `PATCH /clientes/:id/ubicacion` lo pueden usar también los cobradores, pero solo sobre clientes de su ruta. Sin pin, "Mapa" solo busca el texto y puede mostrar varios lugares; con pin, "Cómo llegar" abre Google Maps al punto exacto.

## Firma en pantalla

Cada negocio configura (Membresía, solo el dueño) si pide la firma del cliente: `firmaCobro` (en cada abono) y `firmaVenta` (en la venta) con modo `NO` / `OPCIONAL` / `OBLIGATORIA`. La firma es un PNG (≤ 100 KB) en la tabla `Firma`, con SHA-256 del contenido y del documento (folio, monto, fecha), el usuario que la capturó y la ubicación si hay permiso.
- Cobro obligatorio: el API rechaza el abono sin firma, **excepto** en la sincronización offline (`/abonos/lote`): un cobro ya capturado nunca se pierde por falta de firma.
- Venta obligatoria: no se puede marcar la entrega sin la firma. Una venta se firma una sola vez.
- La firma se imprime en el recibo, el contrato y el pagaré. Es evidencia; para el pagaré como título de crédito conviene además la firma autógrafa (consultar abogado).

## Plataforma (multiempresa)

Cada empresa es un `Negocio` aislado por `negocioId`, con sus usuarios, plan y vigencia. El operador de la plataforma (llave `ADMIN_KEY`) las da de alta, cambia plan/estado, registra pagos y administra planes desde `/plataforma`.

## Reglas de negocio importantes

| Regla | Dónde |
|---|---|
| Un abono no puede exceder el saldo | `AbonosService.registrar` |
| El abono se aplica a las cuotas más antiguas primero | `aplicarPago` (`packages/shared`) |
| Reenviar el mismo `idCliente` no duplica el cobro (captura offline) | `AbonosService.registrar` |
| Anular un abono restablece cuotas, saldo y cancela su comisión | `AbonosService.anular` |
| No se anula un abono ya rendido ni con comisión pagada | `AbonosService.anular` |
| Un cobrador solo cobra cuentas asignadas a él (o sin cobrador) | `AbonosService.registrar` |
| Un vendedor sin rol administrativo siempre vende a su nombre | `VentasService.crear` |
| Cancelar una venta con abonos exige anularlos o marcarla `RECUPERADA` | `VentasService.cancelar` |
| Stock se descuenta al vender y regresa al cancelar/recuperar | `VentasService` |
| Membresía vencida/suspendida → solo lectura (HTTP 402 al escribir) | `MembresiaGuard` |
| Límites de plan (usuarios, clientes, ventas/mes) → HTTP 402 | `MembresiaService.assertLimite` |

## Dinero y fechas

- Montos en `Decimal(10,2)` en la base; la lógica de cálculo usa **centavos enteros** (`packages/shared/src/credito.ts`) y convierte en los bordes. Nunca `Float`.
- Las fechas de vencimiento son **fechas de calendario** guardadas a medianoche UTC.
- "Hoy" siempre se calcula en hora de México (UTC-6 fijo, sin horario de verano), ver `apps/api/src/common/tiempo.ts`.

## Roles

| Rol | Puede |
|---|---|
| `DUENO` | Todo, incluida la configuración de comisiones y alta de administradores |
| `ADMIN` | Todo lo operativo: usuarios (no dueño/admin), productos, rutas, cortes, anulaciones, reportes |
| `VENDEDOR` | Clientes, ventas propias, ver sus comisiones |
| `COBRADOR` | Ruta asignada, registrar cobros, ver sus cortes y comisiones |
| `VENDEDOR_COBRADOR` | Ambos |

## Fuera de alcance por ahora

Apartados con anticipo, compras y proveedores, cobro automático de la membresía (hoy el pago se registra a mano desde `/plataforma`), recargos por atraso o descuentos por pronto pago, notificaciones por WhatsApp/SMS, impresión térmica directa.

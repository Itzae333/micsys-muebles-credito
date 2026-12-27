/**
 * Prueba de humo de punta a punta contra un API en marcha con los datos demo (pnpm seed:demo).
 *   API_URL=http://localhost:3001/api/v1 node apps/api/test/smoke.mjs
 * Valida los flujos de dinero: cobro, idempotencia, sobrepago, anulación, corte, permisos y aislamiento.
 * Crea datos nuevos (un abono y un corte); úsalo sobre una base de desarrollo.
 */
const B = process.env.API_URL ?? 'http://localhost:3001/api/v1';
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };

async function http(path, { token, body, method, headers } = {}) {
  const r = await fetch(B + path, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}
const login = async (email) => (await http('/auth/login', { body: { email, password: 'demo1234' } })).data.token;

const dueno = await login('dueno@demo.com');
const cobrador = await login('cobrador@demo.com');
const vendedor = await login('vendedor@demo.com');

ok((await http('/health')).status === 200, 'health es público');
ok((await http('/ventas')).status === 401, 'sin token → 401');
ok((await http('/reportes/dashboard', { token: vendedor })).status === 403, 'vendedor no ve reportes → 403');
ok((await http('/abonos', { token: vendedor, body: {} })).status === 403, 'vendedor no puede cobrar → 403');

const ruta = (await http('/cobranza/ruta', { token: cobrador })).data;
const cuenta = ruta.cuentas.find((c) => c.saldo > 200);
ok(!!cuenta, 'el cobrador ve su ruta con cuentas');

const id = crypto.randomUUID();
const abono = { ventaId: cuenta.ventaId, monto: 100, pagadoPor: 'Smoke Test', idCliente: id };
const a1 = await http('/abonos', { token: cobrador, body: abono });
ok(a1.status === 201 && a1.data.duplicado === false, 'registra un abono');
const a2 = await http('/abonos', { token: cobrador, body: abono });
ok(a2.data.duplicado === true && a2.data.folioRecibo === a1.data.folioRecibo, 'reenviar el mismo idCliente no duplica');

const exceso = await http('/abonos', { token: cobrador, body: { ...abono, monto: 99_999_999, idCliente: crypto.randomUUID() } });
ok(exceso.status === 400, 'rechaza abono mayor al saldo');

const antes = Number((await http(`/ventas/${cuenta.ventaId}`, { token: dueno })).data.saldo);
ok(antes === cuenta.saldo - 100, 'el saldo baja con el abono');
ok((await http(`/abonos/${a1.data.id}/anular`, { token: cobrador, body: { motivo: 'prueba' } })).status === 403, 'el cobrador no puede anular');
ok((await http(`/abonos/${a1.data.id}/anular`, { token: dueno, body: { motivo: 'smoke' } })).status === 201, 'el dueño anula el abono');
const despues = Number((await http(`/ventas/${cuenta.ventaId}`, { token: dueno })).data.saldo);
ok(despues === cuenta.saldo, 'anular restablece el saldo');

const lote = await http('/abonos/lote', { token: cobrador, body: { abonos: [{ ...abono, idCliente: crypto.randomUUID(), monto: 50 }, { ...abono, idCliente: crypto.randomUUID(), monto: 99_999_999 }] } });
ok(lote.data.resultados[0].ok && !lote.data.resultados[1].ok, 'el lote offline reporta éxito y error por separado');

const yo = (await http('/auth/me', { token: cobrador })).data;
const corte = await http('/rendiciones', { token: dueno, body: { cobradorId: yo.id, montoEntregado: 0 } });
ok(corte.status === 201 && Number(corte.data.diferencia) < 0, 'corte con faltante calcula la diferencia');

const otro = await http('/auth/registro', { body: { negocio: 'Smoke ' + Date.now(), nombre: 'Smoke', email: `smoke${Date.now()}@test.com`, password: 'password123' } });
ok(otro.status === 201, 'registro de un negocio nuevo');
ok((await http(`/ventas/${cuenta.ventaId}`, { token: otro.data.token })).status === 404, 'otro negocio no ve ventas ajenas (aislamiento)');
ok((await http('/admin/negocios')).status === 401, 'rutas de plataforma exigen llave');

// ── Cotizaciones y entregas ──
const prods = (await http('/productos', { token: dueno })).data;
const prodCot = prods.find((p) => p.stock >= 3);
const clientesDemo = (await http('/clientes', { token: dueno })).data;
const fp = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const cotBody = { nombreCliente: 'Prospecto Smoke', items: [{ productoId: prodCot.id, cantidad: 1 }], enganche: 100, numPagos: 20, montoPago: Math.ceil((Number(prodCot.precioCredito) - 100) / 20), periodicidad: 'SEMANAL', fechaPrimerPago: fp };
ok((await http('/cotizaciones', { token: cobrador, body: cotBody })).status === 403, 'el cobrador no puede cotizar');
ok((await http('/cotizaciones', { token: vendedor, body: { ...cotBody, nombreCliente: undefined } })).status === 400, 'cotización sin cliente ni prospecto → 400');
const cot = await http('/cotizaciones', { token: vendedor, body: cotBody });
ok(cot.status === 201 && cot.data.folio > 0, 'el vendedor crea una cotización');
const stockAntes = (await http('/productos', { token: dueno })).data.find((p) => p.id === prodCot.id).stock;
ok(stockAntes === prodCot.stock, 'cotizar no mueve el stock');
ok((await http(`/cotizaciones/${cot.data.id}`, { token: otro.data.token })).status === 404, 'otro negocio no ve la cotización');
const sinCliente = await http(`/cotizaciones/${cot.data.id}/convertir`, { token: vendedor, body: {} });
ok(sinCliente.status === 400, 'un prospecto sin cliente registrado no se convierte');
const conv = await http(`/cotizaciones/${cot.data.id}/convertir`, { token: vendedor, body: { clienteId: clientesDemo[0].id } });
ok(conv.status === 201 && Number(conv.data.saldo) > 0, 'convertir crea la venta');
const stockDespues = (await http('/productos', { token: dueno })).data.find((p) => p.id === prodCot.id).stock;
ok(stockDespues === prodCot.stock - 1, 'la conversión descuenta stock');
ok((await http(`/cotizaciones/${cot.data.id}/convertir`, { token: vendedor, body: { clienteId: clientesDemo[0].id } })).status === 400, 'no se convierte dos veces');
const cotLeida = (await http(`/cotizaciones/${cot.data.id}`, { token: vendedor })).data;
ok(cotLeida.estado === 'CONVERTIDA' && cotLeida.venta?.id === conv.data.id, 'la cotización queda ligada a la venta');
const cot2 = await http('/cotizaciones', { token: vendedor, body: { ...cotBody, clienteId: clientesDemo[0].id, nombreCliente: undefined } });
ok((await http(`/cotizaciones/${cot2.data.id}/cancelar`, { token: vendedor, body: {} })).status === 201, 'cancela una cotización vigente');
ok((await http(`/cotizaciones/${cot2.data.id}/convertir`, { token: vendedor, body: {} })).status === 400, 'una cotización cancelada no se convierte');

ok((await http('/ventas?entrega=PENDIENTE', { token: dueno })).data.some((v) => v.id === conv.data.id), 'la venta nueva aparece como pendiente de entrega');
const ent = await http(`/ventas/${conv.data.id}/entregar`, { token: vendedor, body: { nota: 'Entregado en domicilio' } });
ok(ent.status === 201 && ent.data.entregadaEn, 'marca la venta como entregada');
ok((await http(`/ventas/${conv.data.id}/entregar`, { token: vendedor, body: {} })).status === 400, 'no se entrega dos veces');
ok(!(await http('/ventas?entrega=PENDIENTE', { token: dueno })).data.some((v) => v.id === conv.data.id), 'ya no aparece como pendiente');

// ── Comisión fija, gastos y panel de plataforma ──
const comis = (await http('/comisiones?estado=PENDIENTE', { token: dueno })).data.items;
ok(comis.some((c) => c.esFijo && c.tipo === 'COBRO' && Number(c.monto) === 10), 'el cobrador con monto fijo genera comisión fija ($10 por cobro)');
ok(comis.some((c) => !c.esFijo && c.tipo === 'VENTA'), 'los demás siguen con comisión porcentual');

const g1 = await http('/gastos', { token: cobrador, body: { categoria: 'GASOLINA', monto: 120, nota: 'smoke' } });
ok(g1.status === 201 && g1.data.estado === 'PENDIENTE', 'el cobrador registra gasolina (queda por aprobar)');
ok((await http(`/gastos/${g1.data.id}/revisar`, { token: cobrador, body: { aprobar: true } })).status === 403, 'el cobrador no aprueba sus gastos');
ok((await http(`/gastos/${g1.data.id}/revisar`, { token: dueno, body: { aprobar: false } })).status === 400, 'rechazar exige motivo');
ok((await http(`/gastos/${g1.data.id}/revisar`, { token: dueno, body: { aprobar: true } })).status === 201, 'el dueño aprueba el gasto');
ok((await http(`/gastos/${g1.data.id}/revisar`, { token: dueno, body: { aprobar: true } })).status === 400, 'no se revisa dos veces');
const gd = await http('/gastos', { token: dueno, body: { categoria: 'CASETA', monto: 40 } });
ok(gd.data.estado === 'APROBADO', 'el gasto del dueño nace aprobado');

const AK = { 'x-admin-key': process.env.ADMIN_KEY ?? 'dev-admin-key-123456' };
const planesAdm = (await http('/admin/planes', { headers: AK })).data;
const em = `emp${Date.now()}@test.com`;
const nueva = await http('/admin/negocios', { headers: AK, body: { negocio: 'Empresa Smoke', nombre: 'Dueña Smoke', email: em, password: 'password123', planId: planesAdm[0].id, diasPrueba: 10 } });
ok(nueva.status === 201, 'la plataforma da de alta una empresa con su dueño');
const lg = await http('/auth/login', { body: { email: em, password: 'password123' } });
ok(lg.status === 201 && lg.data.token, 'el dueño nuevo entra a su empresa');
const usrs = await http(`/admin/negocios/${nueva.data.negocioId}/usuarios`, { headers: AK });
ok(usrs.data.length === 1 && usrs.data[0].rol === 'DUENO', 'la plataforma lista los usuarios de la empresa');
await http(`/admin/usuarios/${usrs.data[0].id}`, { headers: AK, method: 'PATCH', body: { activo: false } });
ok((await http('/auth/login', { body: { email: em, password: 'password123' } })).status === 403, 'un usuario desactivado desde plataforma ya no entra');
ok((await http('/admin/negocios', { body: {} })).status === 401, 'alta de empresas exige llave de plataforma');

// ── Corte con gastos mayores a lo cobrado (la empresa le debe a la persona) ──
const T = otro.data.token;
ok((await http('/gastos', { token: T, body: { categoria: 'GASOLINA', monto: 300, nota: 'smoke reembolso' } })).status === 201, 'se registra un gasto sin haber cobrado nada');
const pendSoloGasto = (await http('/rendiciones/pendientes', { token: T })).data;
ok(pendSoloGasto.length === 1 && pendSoloGasto[0].aEntregar === -300 && pendSoloGasto[0].abonos === 0, 'quien solo tiene gastos aprobados aparece en el corte con saldo negativo');
const idPersona = pendSoloGasto[0].cobrador.id;
ok((await http('/rendiciones', { token: T, body: { cobradorId: idPersona, montoEntregado: 0 } })).status === 400, 'un corte con saldo negativo exige elegir reembolsar o diferir');
ok((await http('/rendiciones', { token: T, body: { cobradorId: idPersona, montoEntregado: 0, modo: 'DIFERIR' } })).status === 400, 'diferir no cierra nada si ningún gasto cabe en lo cobrado');
const reemb = await http('/rendiciones', { token: T, body: { cobradorId: idPersona, montoEntregado: 300, modo: 'REEMBOLSAR' } });
ok(reemb.status === 201 && reemb.data.reembolso === true && Number(reemb.data.diferencia) === 0, 'el reembolso completo cuadra (diferencia 0)');
ok((await http('/rendiciones/pendientes', { token: T })).data.length === 0, 'tras el reembolso ya no queda nada pendiente');
await http('/gastos', { token: T, body: { categoria: 'CASETA', monto: 200 } });
const r2 = await http('/rendiciones', { token: T, body: { cobradorId: idPersona, montoEntregado: 150, modo: 'REEMBOLSAR' } });
ok(r2.status === 201 && Number(r2.data.diferencia) === 50, 'un reembolso de menos deja diferencia positiva (se le deben $50)');

// ── El costo de la mercancía solo lo ve el dueño/administrador ──
const prodsV = (await http('/productos', { token: vendedor })).data;
ok(prodsV.length > 0 && prodsV.every((p) => !('costo' in p)), 'el vendedor no recibe el costo de los productos');
ok((await http('/productos', { token: cobrador })).data.every((p) => !('costo' in p)), 'el cobrador tampoco');
ok((await http('/productos', { token: dueno })).data.every((p) => 'costo' in p), 'el dueño sí ve el costo');
const ventaV = (await http(`/ventas/${conv.data.id}`, { token: vendedor })).data;
ok(!('costoTotal' in ventaV) && ventaV.items.every((i) => !('costo' in i)), 'el detalle de venta oculta costos al vendedor');
ok('costoTotal' in (await http(`/ventas/${conv.data.id}`, { token: dueno })).data, 'el dueño ve el costo y margen de la venta');

// ── Inventario: listaSurtido de surtido, entradas, ajustes y bitácora ──
ok((await http('/compras', { token: vendedor })).status === 403, 'el vendedor no ve las compras');
ok((await http('/inventario/entrada', { token: cobrador, body: { items: [{ productoId: prodCot.id, cantidad: 1 }] } })).status === 403, 'el cobrador no da entradas de mercancía');
const stockDe = async (id) => (await http('/productos?todos=1', { token: dueno })).data.find((p) => p.id === id);
const otroProd = prods.find((p) => p.id !== prodCot.id);
ok(Array.isArray((await http('/inventario/sugerido', { token: dueno })).data), 'sugiere productos con poco stock');
const listaSurtido = await http('/compras', { token: dueno, body: { proveedor: 'Proveedor Smoke', items: [{ productoId: prodCot.id, cantidad: 3 }, { productoId: prodCot.id, cantidad: 2 }] } });
ok(listaSurtido.status === 201 && listaSurtido.data.estado === 'BORRADOR' && listaSurtido.data.items.length === 1 && listaSurtido.data.items[0].cantidadPedida === 5, 'crea una listaSurtido de surtido (junta renglones repetidos)');
ok((await http(`/compras/${listaSurtido.data.id}`, { token: otro.data.token })).status === 404, 'otro negocio no ve la listaSurtido');
const stockAntesCompra = await stockDe(prodCot.id);
ok(stockAntesCompra.stock === (await stockDe(prodCot.id)).stock, 'una listaSurtido de surtido no mueve el stock');
const recLista = await http(`/compras/${listaSurtido.data.id}/recibir`, { token: dueno, body: { items: [{ productoId: prodCot.id, cantidadRecibida: 4, costo: 777 }, { productoId: otroProd.id, cantidadRecibida: 2 }] } });
ok(recLista.status === 201 && recLista.data.estado === 'RECIBIDA', 'recibe la listaSurtido (llegó 4 de 5 y algo que no estaba)');
const stockTrasCompra = await stockDe(prodCot.id);
ok(stockTrasCompra.stock === stockAntesCompra.stock + 4 && Number(stockTrasCompra.costo) === 777, 'suma lo recibido al stock y actualiza el costo');
ok((await http(`/compras/${listaSurtido.data.id}/recibir`, { token: dueno, body: { items: [{ productoId: prodCot.id, cantidadRecibida: 4 }] } })).status === 400, 'una listaSurtido no se recibe dos veces');
const entDir = await http('/inventario/entrada', { token: dueno, body: { nota: 'directa', items: [{ productoId: prodCot.id, cantidad: 3, costo: 800 }] } });
ok(entDir.status === 201 && (await stockDe(prodCot.id)).stock === stockTrasCompra.stock + 3, 'entrada directa sin listaSurtido previa');
ok((await http('/inventario/ajuste', { token: dueno, body: { productoId: prodCot.id, stockNuevo: 5, motivo: 'x' } })).status === 400, 'un ajuste exige motivo');
const ajusteOk = await http('/inventario/ajuste', { token: dueno, body: { productoId: prodCot.id, stockNuevo: 5, motivo: 'Conteo físico' } });
ok(ajusteOk.status === 201 && (await stockDe(prodCot.id)).stock === 5, 'ajusta el stock a un conteo físico');
ok((await http('/inventario/ajuste', { token: dueno, body: { productoId: prodCot.id, stockNuevo: 5, motivo: 'Conteo físico' } })).status === 400, 'un ajuste sin cambio se rechaza');
const movsInv = (await http(`/inventario/movimientos?productoId=${prodCot.id}`, { token: dueno })).data;
const tiposInv = new Set(movsInv.map((m) => m.tipo));
ok(tiposInv.has('ENTRADA') && tiposInv.has('AJUSTE') && tiposInv.has('VENTA'), 'la bitácora registra entradas, ajustes y ventas');
ok(movsInv.every((m) => typeof m.stockDespues === 'number' && m.usuario?.nombre), 'cada movimiento dice quién y cómo quedó el stock');
const l2 = await http('/compras', { token: dueno, body: { items: [{ productoId: prodCot.id, cantidad: 1 }] } });
ok((await http(`/compras/${l2.data.id}/cancelar`, { token: dueno, body: {} })).status === 201, 'cancela una listaSurtido');
ok((await http(`/compras/${l2.data.id}/recibir`, { token: dueno, body: { items: [{ productoId: prodCot.id, cantidadRecibida: 1 }] } })).status === 400, 'una listaSurtido cancelada no se recibe');

// ── Bitácora completa: todo movimiento de un producto cuadra con su stock ──
const pt = (await http('/productos', { token: dueno, body: { nombre: `Producto bitácora ${Date.now()}`, costo: 500, precioContado: 900, precioCredito: 1000, stock: 5 } })).data;
await http('/inventario/entrada', { token: dueno, body: { items: [{ productoId: pt.id, cantidad: 3, costo: 520 }] } });
const ventaBase = { clienteId: clientesDemo[0].id, items: [{ productoId: pt.id, cantidad: 2 }], enganche: 0, numPagos: 10, montoPago: 100, periodicidad: 'SEMANAL', fechaPrimerPago: fp };
const vt = await http('/ventas', { token: vendedor, body: ventaBase });
ok(vt.status === 201, 'venta del producto de bitácora');
ok((await http(`/ventas/${vt.data.id}/entregar`, { token: vendedor, body: {} })).status === 201, 'entrega al cliente');
ok((await http(`/ventas/${vt.data.id}/cancelar`, { token: dueno, body: { estado: 'RECUPERADA', motivo: 'Prueba de bitácora' } })).status === 201, 'recupera la venta (el mueble regresa)');
await http(`/productos/${pt.id}`, { token: dueno, method: 'PATCH', body: { stock: 4 } });
const movsPt = (await http(`/inventario/movimientos?productoId=${pt.id}`, { token: dueno })).data;
const stockPt = (await http('/productos?todos=1', { token: dueno })).data.find((p) => p.id === pt.id).stock;
const tiposPt = new Set(movsPt.map((m) => m.tipo));
ok(['ENTRADA', 'VENTA', 'ENTREGA', 'DEVOLUCION', 'AJUSTE'].every((t) => tiposPt.has(t)), 'la bitácora tiene entrada, venta, entrega, devolución y ajuste');
ok(movsPt.reduce((s, m) => s + m.cantidad, 0) === stockPt, `la suma de movimientos (${movsPt.reduce((s, m) => s + m.cantidad, 0)}) cuadra con el stock (${stockPt})`);
ok(movsPt.every((m) => m.usuario?.nombre && m.stockDespues >= 0), 'todos los movimientos dicen quién y nunca dejan stock negativo');
ok(movsPt.find((m) => m.tipo === 'ENTREGA')?.venta?.cliente?.nombre === clientesDemo[0].nombre, 'la entrega queda ligada a la venta y al cliente');
ok((await http(`/inventario/movimientos?productoId=${pt.id}&tipo=VENTA`, { token: dueno })).data.every((m) => m.tipo === 'VENTA'), 'se puede filtrar la bitácora por tipo');
// Última pieza vendida a la vez por dos vendedores: solo una venta procede y el stock no queda negativo.
await http('/inventario/ajuste', { token: dueno, body: { productoId: pt.id, stockNuevo: 1, motivo: 'Dejar una pieza' } });
const dos = await Promise.all([1, 2].map(() => http('/ventas', { token: vendedor, body: { ...ventaBase, items: [{ productoId: pt.id, cantidad: 1 }] } })));
const estados = dos.map((r) => r.status).sort();
ok(estados[0] === 201 && estados[1] === 400, 'dos ventas simultáneas de la última pieza: solo una procede');
ok((await http('/productos?todos=1', { token: dueno })).data.find((p) => p.id === pt.id).stock === 0, 'el stock queda en 0, nunca en negativo');
ok((await http(`/inventario/movimientos/${movsPt[0].id}`, { token: dueno, method: 'DELETE' })).status === 404, 'la bitácora no tiene forma de borrar movimientos');

// ── Firma del cliente en pantalla ──
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
ok((await http('/membresia/firmas', { token: cobrador, method: 'PATCH', body: { firmaCobro: 'OBLIGATORIA' } })).status === 403, 'solo el dueño configura las firmas');
ok((await http('/membresia/firmas', { token: dueno, method: 'PATCH', body: { firmaCobro: 'OBLIGATORIA', firmaVenta: 'OBLIGATORIA' } })).status === 200, 'el dueño exige firma en cobros y ventas');
const cuenta2 = (await http('/cobranza/ruta', { token: cobrador })).data.cuentas.find((c) => c.saldo > 200);
const sinFirma = await http('/abonos', { token: cobrador, body: { ventaId: cuenta2.ventaId, monto: 50, pagadoPor: 'Smoke', idCliente: crypto.randomUUID() } });
ok(sinFirma.status === 400, 'con firma obligatoria, un cobro sin firma se rechaza');
ok((await http('/abonos', { token: cobrador, body: { ventaId: cuenta2.ventaId, monto: 50, pagadoPor: 'Smoke', firma: 'data:image/png;base64,<script>', idCliente: crypto.randomUUID() } })).status === 400, 'una firma con formato inválido se rechaza');
const conFirma = await http('/abonos', { token: cobrador, body: { ventaId: cuenta2.ventaId, monto: 50, pagadoPor: 'Smoke', firma: PNG, idCliente: crypto.randomUUID() } });
ok(conFirma.status === 201, 'un cobro con firma se registra');
const rec = (await http(`/abonos/${conFirma.data.id}/recibo`, { token: cobrador })).data;
ok(rec.firma?.imagen === PNG && rec.firma.hash.length === 64, 'el recibo trae la firma y su huella SHA-256');
const loteSf = await http('/abonos/lote', { token: cobrador, body: { abonos: [{ ventaId: cuenta2.ventaId, monto: 10, pagadoPor: 'Smoke offline', idCliente: crypto.randomUUID() }] } });
ok(loteSf.data.resultados[0].ok === true, 'un cobro capturado offline se acepta aunque no traiga firma');
const vnueva = await http('/ventas', { token: vendedor, body: { clienteId: clientesDemo[0].id, items: [{ productoId: prodCot.id, cantidad: 1 }], enganche: 0, numPagos: 20, montoPago: Math.ceil(Number(prodCot.precioCredito) / 20), periodicidad: 'SEMANAL', fechaPrimerPago: fp } });
ok(vnueva.status === 201, 'crea una venta para firmar');
ok((await http(`/ventas/${vnueva.data.id}/entregar`, { token: vendedor, body: {} })).status === 400, 'con firma obligatoria no se entrega sin la firma del cliente');
ok((await http(`/ventas/${vnueva.data.id}/firmar`, { token: vendedor, body: { imagen: PNG } })).status === 201, 'el vendedor guarda la firma del cliente');
ok((await http(`/ventas/${vnueva.data.id}/firmar`, { token: vendedor, body: { imagen: PNG } })).status === 400, 'la firma de una venta no se reemplaza');
ok((await http(`/ventas/${vnueva.data.id}`, { token: otro.data.token })).status === 404, 'otro negocio no ve la firma');
ok((await http(`/ventas/${vnueva.data.id}/entregar`, { token: vendedor, body: {} })).status === 201, 'con firma ya se puede entregar');
ok((await http(`/ventas/${vnueva.data.id}`, { token: vendedor })).data.firma?.hash?.length === 64, 'el detalle de la venta incluye la firma');
await http('/membresia/firmas', { token: dueno, method: 'PATCH', body: { firmaCobro: 'NO', firmaVenta: 'NO' } });

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodo en orden ✔');
process.exit(fallos ? 1 : 0);

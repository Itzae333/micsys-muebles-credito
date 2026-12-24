'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { diasAtraso, esAdmin, puedeCobrar } from '@muebles/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fecha, fechaDia, fechaHora, money } from '@/lib/format';
import { FormCobro } from '@/components/form-cobro';
import { PadFirma } from '@/components/pad-firma';
import { Alerta, Badge, Button, Card, Cargando, Dinero, ErrorMsg, Field, Modal, Select, Tabla, Td, Textarea, Titulo, tonoVenta } from '@/components/ui';

interface Detalle {
  id: string;
  folio: number;
  fecha: string;
  estado: string;
  total: string;
  costoTotal: string;
  enganche: string;
  saldo: string;
  numPagos: number;
  montoPago: string;
  periodicidad: string;
  entregadaEn: string | null;
  notaEntrega: string | null;
  entregadaPor: { nombre: string } | null;
  firma: { imagen: string; firmante: string; creadaEn: string } | null;
  negocio: { firmaVenta: 'NO' | 'OPCIONAL' | 'OBLIGATORIA' };
  cliente: { id: string; nombre: string; telefono: string | null; domicilio: string };
  vendedor: { nombre: string };
  cobrador: { id: string; nombre: string } | null;
  ruta: { nombre: string } | null;
  items: Array<{ id: string; cantidad: number; precioCredito: string; producto: { nombre: string } }>;
  cuotas: Array<{ id: string; numero: number; fechaVence: string; monto: string; montoPagado: string; estado: string }>;
  abonos: Array<{ id: string; fecha: string; monto: string; tipo: string; pagadoPor: string; folioRecibo: number; anulado: boolean; anuladoMotivo: string | null; cobradoPor: { nombre: string } }>;
}

export default function VentaDetalle() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['venta', id], queryFn: () => api<Detalle>(`/ventas/${id}`) });
  const [cobrar, setCobrar] = useState(false);
  const [anular, setAnular] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState(false);
  const [entregar, setEntregar] = useState(false);
  const [notaEntrega, setNotaEntrega] = useState('');
  const [motivo, setMotivo] = useState('');
  const [estadoFinal, setEstadoFinal] = useState<'CANCELADA' | 'RECUPERADA'>('CANCELADA');
  const [error, setError] = useState<unknown>();
  const [firmando, setFirmando] = useState(false);
  const [firmaImg, setFirmaImg] = useState<string | null>(null);
  // Al terminar de capturar la venta se llega con ?firmar=1 para pedir la firma del cliente.
  const [pedirFirma, setPedirFirma] = useState(false);
  useEffect(() => setPedirFirma(new URLSearchParams(window.location.search).get('firmar') === '1'), []);
  const sinFirma = q.data && !q.data.firma && q.data.negocio.firmaVenta !== 'NO' && q.data.estado !== 'CANCELADA';
  useEffect(() => {
    if (pedirFirma && sinFirma) setFirmando(true);
  }, [pedirFirma, sinFirma]);

  const v = q.data;
  if (q.isLoading) return <Cargando />;
  if (!v) return <ErrorMsg e={q.error} />;

  const admin = usuario ? esAdmin(usuario.rol) : false;
  const hoy = new Date(Date.now() - 6 * 3600e3);
  const hoyUTC = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()));
  let vencido = 0;
  let deHoy = 0;
  for (const c of v.cuotas) {
    const falta = Number(c.monto) - Number(c.montoPagado);
    if (falta <= 0) continue;
    if (diasAtraso(new Date(c.fechaVence), hoyUTC) > 0) vencido += falta;
    else if (new Date(c.fechaVence).getTime() === hoyUTC.getTime()) deHoy += falta;
  }
  const pagado = Number(v.total) - Number(v.saldo);
  const refrescar = () => void Promise.all([qc.invalidateQueries({ queryKey: ['venta', id] }), qc.invalidateQueries({ queryKey: ['ventas'] })]);

  async function hacer(path: string, body: unknown, cerrar: () => void) {
    setError(undefined);
    try {
      await api(path, { body });
      cerrar();
      setMotivo('');
      refrescar();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <Titulo
        acciones={
          <>
            <Link href={`/contrato/${v.id}`} target="_blank" className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50">Contrato y pagaré</Link>
            {sinFirma && <Button variante="secundario" onClick={() => setFirmando(true)}>Firma del cliente</Button>}
            {v.estado === 'ACTIVA' && !v.entregadaEn && <Button variante="secundario" onClick={() => setEntregar(true)}>Marcar entregada</Button>}
            {v.estado === 'ACTIVA' && usuario && puedeCobrar(usuario.rol) && <Button onClick={() => setCobrar(true)}>Registrar cobro</Button>}
            {v.estado === 'ACTIVA' && admin && <Button variante="secundario" onClick={() => setCancelar(true)}>Cancelar / recuperar</Button>}
          </>
        }
      >
        Venta #{v.folio} <Badge tono={tonoVenta(v.estado)}>{v.estado.toLowerCase()}</Badge>
      </Titulo>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card titulo="Cuenta" className="lg:col-span-1">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-gray-500">Cliente</dt><dd><Link href={`/clientes/${v.cliente.id}`} className="font-medium text-brand-700 hover:underline">{v.cliente.nombre}</Link><br />{v.cliente.domicilio}{v.cliente.telefono && <><br />{v.cliente.telefono}</>}</dd></div>
            <div><dt className="text-xs text-gray-500">Vendió</dt><dd>{v.vendedor.nombre} · {fecha(v.fecha)}</dd></div>
            <div><dt className="text-xs text-gray-500">Entrega</dt><dd>{v.entregadaEn ? <>Entregada el {fecha(v.entregadaEn)}{v.entregadaPor ? ` por ${v.entregadaPor.nombre}` : ''}{v.notaEntrega ? ` · ${v.notaEntrega}` : ''}</> : <Badge tono="ambar">pendiente de entregar</Badge>}</dd></div>
            <div>
              <dt className="text-xs text-gray-500">Firma del cliente</dt>
              <dd>
                {v.firma ? (
                  <>
                    <img src={v.firma.imagen} alt="Firma del cliente" className="h-16 w-auto rounded border border-gray-200 bg-white" />
                    <span className="text-xs text-gray-500">Firmó en pantalla el {fecha(v.firma.creadaEn)}</span>
                  </>
                ) : v.negocio.firmaVenta === 'NO' ? (
                  <span className="text-gray-500">No se solicita</span>
                ) : (
                  <Badge tono={v.negocio.firmaVenta === 'OBLIGATORIA' ? 'rojo' : 'ambar'}>{v.negocio.firmaVenta === 'OBLIGATORIA' ? 'falta (requerida para entregar)' : 'sin firma'}</Badge>
                )}
              </dd>
            </div>
            <div><dt className="text-xs text-gray-500">Cobra</dt><dd>{v.cobrador?.nombre ?? 'Sin asignar'}{v.ruta ? ` · ${v.ruta.nombre}` : ''}</dd></div>
            <hr />
            <div className="flex justify-between"><dt>Total a crédito</dt><dd><Dinero v={v.total} /></dd></div>
            <div className="flex justify-between"><dt>Enganche</dt><dd><Dinero v={v.enganche} /></dd></div>
            <div className="flex justify-between"><dt>Pagado en abonos</dt><dd><Dinero v={pagado - Number(v.enganche)} /></dd></div>
            <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Saldo</dt><dd><Dinero v={v.saldo} /></dd></div>
            {v.estado === 'ACTIVA' && vencido > 0 && <Alerta>Vencido: <b>{money(vencido)}</b></Alerta>}
            {admin && <p className="text-xs text-gray-500">Costo mercancía {money(v.costoTotal)} · margen {money(Number(v.total) - Number(v.costoTotal))}</p>}
          </dl>
          <ul className="mt-3 space-y-1 border-t pt-3 text-sm">
            {v.items.map((i) => <li key={i.id}>{i.cantidad} × {i.producto.nombre} <span className="text-gray-500">({money(i.precioCredito)})</span></li>)}
          </ul>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card titulo={`Calendario (${v.numPagos} pagos ${v.periodicidad.toLowerCase()}es)`}>
            <div className="max-h-96 overflow-y-auto">
              <Tabla cabeceras={['#', 'Vence', 'Monto', 'Pagado', 'Estado']}>
                {v.cuotas.map((c) => {
                  const atras = c.estado !== 'PAGADA' && diasAtraso(new Date(c.fechaVence), hoyUTC) > 0;
                  return (
                    <tr key={c.id} className={atras ? 'bg-red-50' : ''}>
                      <Td>{c.numero}</Td>
                      <Td>{fechaDia(c.fechaVence)}</Td>
                      <Td><Dinero v={c.monto} /></Td>
                      <Td><Dinero v={c.montoPagado} /></Td>
                      <Td><Badge tono={c.estado === 'PAGADA' ? 'verde' : atras ? 'rojo' : c.estado === 'PARCIAL' ? 'ambar' : 'gris'}>{atras ? 'vencida' : c.estado.toLowerCase()}</Badge></Td>
                    </tr>
                  );
                })}
              </Tabla>
            </div>
          </Card>

          <Card titulo="Cobros recibidos">
            <Tabla cabeceras={['Recibo', 'Fecha', 'Monto', 'Pagó', 'Lo recibió', '']} vacio={v.abonos.length ? undefined : 'Aún no hay cobros'}>
              {v.abonos.map((a) => (
                <tr key={a.id} className={a.anulado ? 'text-gray-400 line-through' : ''}>
                  <Td>#{a.folioRecibo}{a.tipo === 'ENGANCHE' && <Badge tono="azul">enganche</Badge>}</Td>
                  <Td>{fechaHora(a.fecha)}</Td>
                  <Td><Dinero v={a.monto} /></Td>
                  <Td>{a.pagadoPor}</Td>
                  <Td>{a.cobradoPor.nombre}</Td>
                  <Td className="space-x-2 whitespace-nowrap text-right no-underline">
                    {!a.anulado && <Link href={`/recibo/${a.id}`} target="_blank" className="text-brand-700 hover:underline">Recibo</Link>}
                    {a.anulado && <span title={a.anuladoMotivo ?? ''} className="no-underline">anulado</span>}
                    {admin && !a.anulado && a.tipo === 'ABONO' && <button className="text-red-700 hover:underline" onClick={() => setAnular(a.id)}>Anular</button>}
                  </Td>
                </tr>
              ))}
            </Tabla>
          </Card>
        </div>
      </div>

      <Modal abierto={cobrar} titulo="Registrar cobro" onCerrar={() => setCobrar(false)}>
        <FormCobro
          cuenta={{ ventaId: v.id, folio: v.folio, clienteNombre: v.cliente.nombre, saldo: Number(v.saldo), montoPago: Number(v.montoPago), sugerido: vencido + deHoy, vencido }}
          onListo={() => { setCobrar(false); refrescar(); }}
        />
      </Modal>

      <Modal abierto={firmando} titulo="Firma del cliente" onCerrar={() => setFirmando(false)}>
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            <b>{v.cliente.nombre}</b> firma para confirmar la compra de la venta #{v.folio} por {money(v.total)}, a pagar en {v.numPagos} pagos de {money(v.montoPago)}.
          </p>
          <PadFirma onChange={setFirmaImg} alto={200} />
          <ErrorMsg e={error} />
          <Button className="w-full" disabled={!firmaImg} onClick={() => hacer(`/ventas/${id}/firmar`, { imagen: firmaImg }, () => setFirmando(false))}>
            Guardar firma
          </Button>
        </div>
      </Modal>

      <Modal abierto={entregar} titulo="Marcar mercancía entregada" onCerrar={() => setEntregar(false)}>
        <div className="space-y-3">
          <Field label="Nota (opcional)" hint="Ej. quién recibió, observaciones"><Textarea value={notaEntrega} onChange={(e) => setNotaEntrega(e.target.value)} /></Field>
          <ErrorMsg e={error} />
          <Button onClick={() => hacer(`/ventas/${id}/entregar`, { nota: notaEntrega.trim() || undefined }, () => setEntregar(false))}>Confirmar entrega</Button>
        </div>
      </Modal>

      <Modal abierto={!!anular} titulo="Anular cobro" onCerrar={() => setAnular(null)}>
        <div className="space-y-3">
          <Alerta tono="ambar">El saldo y las cuotas se restablecen y la comisión del cobro se cancela. No se puede anular un cobro que ya entró en un corte.</Alerta>
          <Field label="Motivo"><Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
          <ErrorMsg e={error} />
          <Button variante="peligro" disabled={motivo.trim().length < 3} onClick={() => hacer(`/abonos/${anular}/anular`, { motivo }, () => setAnular(null))}>Anular cobro</Button>
        </div>
      </Modal>

      <Modal abierto={cancelar} titulo="Cancelar o recuperar venta" onCerrar={() => setCancelar(false)}>
        <div className="space-y-3">
          <Field label="¿Qué pasó?">
            <Select value={estadoFinal} onChange={(e) => setEstadoFinal(e.target.value as typeof estadoFinal)}>
              <option value="CANCELADA">Cancelar la venta (no hay abonos)</option>
              <option value="RECUPERADA">Recuperada: se recogió el mueble por falta de pago</option>
            </Select>
          </Field>
          <Field label="Motivo"><Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
          <Alerta tono="ambar">El mueble regresa al inventario y las comisiones pendientes de esta venta se cancelan.</Alerta>
          <ErrorMsg e={error} />
          <Button variante="peligro" disabled={motivo.trim().length < 3} onClick={() => hacer(`/ventas/${id}/cancelar`, { motivo, estado: estadoFinal }, () => setCancelar(false))}>Confirmar</Button>
        </div>
      </Modal>
    </>
  );
}

'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fecha, fechaDia, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, Cargando, Dinero, ErrorMsg, Field, Modal, Select, Titulo, tonoCotizacion } from '@/components/ui';

interface Detalle {
  id: string;
  folio: number;
  fecha: string;
  vigenteHasta: string;
  estadoEfectivo: string;
  nombreCliente: string;
  telefonoCliente: string | null;
  clienteId: string | null;
  total: string;
  enganche: string;
  numPagos: number;
  montoPago: string;
  periodicidad: string;
  fechaPrimerPago: string;
  notas: string | null;
  vendedor: { nombre: string };
  venta: { id: string; folio: number } | null;
  items: Array<{ id: string; cantidad: number; precioCredito: string; producto: { nombre: string } }>;
}

export default function CotizacionDetalle() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['cotizacion', id], queryFn: () => api<Detalle>(`/cotizaciones/${id}`) });
  const clientes = useQuery({ queryKey: ['clientes', ''], queryFn: () => api<Array<{ id: string; nombre: string }>>('/clientes') });
  const rutas = useQuery({ queryKey: ['rutas'], queryFn: () => api<Array<{ id: string; nombre: string; cobrador: { id: string } | null }>>('/rutas').catch(() => []) });
  const [conv, setConv] = useState(false);
  const [clienteId, setClienteId] = useState('');
  const [rutaId, setRutaId] = useState('');
  const [error, setError] = useState<unknown>();
  const [ocupado, setOcupado] = useState(false);

  const c = q.data;
  if (q.isLoading) return <Cargando />;
  if (!c) return <ErrorMsg e={q.error} />;
  const vigente = c.estadoEfectivo === 'VIGENTE';

  async function convertir() {
    setError(undefined);
    setOcupado(true);
    try {
      const r = rutas.data?.find((x) => x.id === rutaId);
      const v = await api<{ id: string }>(`/cotizaciones/${id}/convertir`, {
        body: { clienteId: c!.clienteId ? undefined : clienteId || undefined, rutaId: rutaId || undefined, cobradorId: r?.cobrador?.id },
      });
      void qc.invalidateQueries({ queryKey: ['cotizaciones'] });
      router.replace(`/ventas/${v.id}`);
    } catch (e) {
      setError(e);
      setOcupado(false);
    }
  }

  async function cancelar() {
    setError(undefined);
    try {
      await api(`/cotizaciones/${id}/cancelar`, { body: {} });
      void qc.invalidateQueries({ queryKey: ['cotizacion', id] });
      void qc.invalidateQueries({ queryKey: ['cotizaciones'] });
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <Titulo
        acciones={
          <>
            <Link href={`/cotizacion/${c.id}`} target="_blank" className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50">Imprimir / compartir</Link>
            {vigente && <Button onClick={() => setConv(true)}>Convertir en venta</Button>}
            {vigente && <Button variante="secundario" onClick={cancelar}>Cancelar</Button>}
          </>
        }
      >
        Cotización #{c.folio} <Badge tono={tonoCotizacion(c.estadoEfectivo)}>{c.estadoEfectivo.toLowerCase()}</Badge>
      </Titulo>
      <ErrorMsg e={error} />
      {c.venta && <Alerta tono="verde">Convertida en la <Link className="font-medium underline" href={`/ventas/${c.venta.id}`}>venta #{c.venta.folio}</Link>.</Alerta>}
      {c.estadoEfectivo === 'VENCIDA' && <Alerta tono="ambar">La cotización venció el {fecha(c.vigenteHasta)}. Crea una nueva con los precios vigentes.</Alerta>}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card titulo="Cliente y vendedor">
          <dl className="space-y-1 text-sm">
            <div><dt className="text-xs text-gray-500">Cliente</dt><dd className="font-medium">{c.nombreCliente}{c.clienteId ? '' : ' (prospecto)'}{c.telefonoCliente && ` · ${c.telefonoCliente}`}</dd></div>
            <div><dt className="text-xs text-gray-500">Cotizó</dt><dd>{c.vendedor.nombre} · {fecha(c.fecha)}</dd></div>
            <div><dt className="text-xs text-gray-500">Vigente hasta</dt><dd>{fecha(c.vigenteHasta)}</dd></div>
            {c.notas && <div><dt className="text-xs text-gray-500">Notas</dt><dd>{c.notas}</dd></div>}
          </dl>
        </Card>
        <Card titulo="Plan">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>Total a crédito</dt><dd className="font-semibold"><Dinero v={c.total} /></dd></div>
            <div className="flex justify-between"><dt>Enganche</dt><dd><Dinero v={c.enganche} /></dd></div>
            <div className="flex justify-between"><dt>{c.numPagos} pagos {c.periodicidad.toLowerCase()}es de</dt><dd><Dinero v={c.montoPago} /></dd></div>
            <div className="flex justify-between"><dt>Primer pago</dt><dd>{fechaDia(c.fechaPrimerPago)}</dd></div>
          </dl>
          <ul className="mt-3 space-y-1 border-t pt-3 text-sm">
            {c.items.map((i) => <li key={i.id}>{i.cantidad} × {i.producto.nombre} <span className="text-gray-500">({money(i.precioCredito)})</span></li>)}
          </ul>
        </Card>
      </div>

      <Modal abierto={conv} titulo="Convertir en venta" onCerrar={() => setConv(false)}>
        <div className="space-y-3">
          <Alerta tono="azul">Se crea la venta con este plan, se descuenta el stock y se registra el enganche como cobro del vendedor.</Alerta>
          {!c.clienteId && (
            <Field label="Cliente" hint="El prospecto debe estar registrado como cliente. Regístralo en Clientes y selecciónalo aquí.">
              <Select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">Selecciona un cliente…</option>
                {clientes.data?.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Ruta (opcional)">
            <Select value={rutaId} onChange={(e) => setRutaId(e.target.value)}>
              <option value="">Sin ruta</option>
              {rutas.data?.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            </Select>
          </Field>
          <ErrorMsg e={error} />
          <Button disabled={ocupado || (!c.clienteId && !clienteId)} onClick={convertir}>{ocupado ? 'Convirtiendo…' : 'Crear la venta'}</Button>
        </div>
      </Modal>
    </>
  );
}

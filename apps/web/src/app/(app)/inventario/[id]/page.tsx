'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fechaHora, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, Cargando, ErrorMsg, Field, Input, Select, Titulo } from '@/components/ui';

interface Item {
  id: string;
  productoId: string;
  cantidadPedida: number;
  cantidadRecibida: number;
  costo: string | null;
  producto: { id: string; nombre: string; sku: string | null; stock: number; costo: string };
}
interface Detalle {
  id: string;
  folio: number;
  proveedor: string | null;
  nota: string | null;
  estado: 'BORRADOR' | 'RECIBIDA' | 'CANCELADA';
  creadaEn: string;
  recibidaEn: string | null;
  creadaPor: { nombre: string };
  recibidaPor: { nombre: string } | null;
  items: Item[];
}
interface Producto { id: string; nombre: string; stock: number; costo: string }
interface Fila { productoId: string; nombre: string; pedida: number; recibida: string; costo: string; stock: number }

/** Detalle de una lista de surtido / entrada. Si está por recibir, aquí se captura lo que de verdad llegó. */
export default function DetalleCompra() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['compra', id], queryFn: () => api<Detalle>(`/compras/${id}`), refetchOnWindowFocus: false });
  const prods = useQuery({ queryKey: ['productos-todos'], queryFn: () => api<Producto[]>('/productos?todos=1') });
  const [filas, setFilas] = useState<Fila[]>([]);
  const [nota, setNota] = useState('');
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);
  const [iniciado, setIniciado] = useState('');
  const c = q.data;

  useEffect(() => {
    // Se llena una sola vez: un refresco de datos no debe borrar lo que el dueño ya capturó.
    if (c?.estado === 'BORRADOR' && iniciado !== c.id) {
      setIniciado(c.id);
      setFilas(c.items.map((i) => ({ productoId: i.productoId, nombre: i.producto.nombre, pedida: i.cantidadPedida, recibida: String(i.cantidadPedida), costo: String(Number(i.producto.costo)), stock: i.producto.stock })));
      setNota(c.nota ?? '');
    }
  }, [c, iniciado]);

  if (q.isLoading) return <Cargando />;
  if (!c) return <ErrorMsg e={q.error} />;

  const cambiar = (i: number, v: Partial<Fila>) => setFilas(filas.map((f, j) => (j === i ? { ...f, ...v } : f)));
  const agregables = prods.data?.filter((p) => !filas.some((f) => f.productoId === p.id));
  const refrescar = () => void qc.invalidateQueries();

  async function recibir() {
    setError(undefined);
    setEnviando(true);
    try {
      await api(`/compras/${id}/recibir`, {
        method: 'POST',
        body: { nota: nota.trim() || null, items: filas.map((f) => ({ productoId: f.productoId, cantidadRecibida: Number(f.recibida) || 0, ...(f.costo !== '' ? { costo: Number(f.costo) } : {}) })) },
      });
      refrescar();
    } catch (e) {
      setError(e);
    } finally {
      setEnviando(false);
    }
  }
  async function cancelar() {
    if (!window.confirm('¿Cancelar esta lista de surtido?')) return;
    setError(undefined);
    try {
      await api(`/compras/${id}/cancelar`, { body: {} });
      refrescar();
    } catch (e) {
      setError(e);
    }
  }

  const tono = c.estado === 'RECIBIDA' ? 'verde' : c.estado === 'CANCELADA' ? 'gris' : 'ambar';
  return (
    <>
      <Titulo acciones={<Link href="/inventario" className="text-sm text-brand-700 hover:underline">← Inventario</Link>}>
        {c.estado === 'RECIBIDA' && !c.items.some((i) => i.cantidadPedida > 0) ? 'Entrada' : 'Lista de surtido'} #{c.folio}{' '}
        <Badge tono={tono}>{c.estado === 'BORRADOR' ? 'por recibir' : c.estado.toLowerCase()}</Badge>
      </Titulo>
      <p className="mb-4 text-sm text-gray-600">
        Creada por {c.creadaPor.nombre} el {fechaHora(c.creadaEn)}
        {c.recibidaEn && <> · Recibida por {c.recibidaPor?.nombre} el {fechaHora(c.recibidaEn)}</>}
        {c.proveedor && <> · Proveedor: {c.proveedor}</>}
      </p>

      {c.estado === 'BORRADOR' ? (
        <div className="space-y-4">
          <Alerta tono="azul">Ajusta lo que <b>de verdad llegó</b> a la bodega (puede ser menos o más que la lista), el costo de este lote y agrega lo que llegó sin estar en la lista. Al confirmar se suma al stock.</Alerta>
          <Card titulo="Mercancía recibida">
            <div className="space-y-3">
              <div className="hidden grid-cols-12 gap-2 text-xs uppercase tracking-wide text-gray-500 sm:grid">
                <div className="col-span-5">Producto</div><div className="col-span-2">Pedido</div><div className="col-span-2">Llegó</div><div className="col-span-3">Costo c/u</div>
              </div>
              {filas.map((f, i) => (
                <div key={f.productoId} className="grid grid-cols-12 items-center gap-2 border-b border-gray-100 pb-3 sm:border-0 sm:pb-0">
                  <div className="col-span-12 sm:col-span-5"><span className="font-medium">{f.nombre}</span> <span className="text-xs text-gray-500">(hay {f.stock})</span></div>
                  <div className="col-span-3 text-sm sm:col-span-2"><span className="text-xs text-gray-500 sm:hidden">Pidió </span>{f.pedida}</div>
                  <div className="col-span-4 sm:col-span-2"><Input type="number" min="0" value={f.recibida} onChange={(e) => cambiar(i, { recibida: e.target.value })} aria-label={`Llegó de ${f.nombre}`} /></div>
                  <div className="col-span-5 sm:col-span-3"><Input type="number" step="0.01" min="0" value={f.costo} onChange={(e) => cambiar(i, { costo: e.target.value })} aria-label={`Costo de ${f.nombre}`} placeholder="Costo c/u" /></div>
                </div>
              ))}
              <Field label="Agregar algo que llegó y no estaba en la lista">
                <Select value="" onChange={(e) => { const p = prods.data?.find((x) => x.id === e.target.value); if (p) setFilas([...filas, { productoId: p.id, nombre: p.nombre, pedida: 0, recibida: '1', costo: String(Number(p.costo)), stock: p.stock }]); }}>
                  <option value="">Elige un producto…</option>
                  {agregables?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </Select>
              </Field>
            </div>
          </Card>
          <Field label="Nota (opcional)"><Input value={nota} onChange={(e) => setNota(e.target.value)} /></Field>
          <ErrorMsg e={error} />
          <div className="flex flex-wrap gap-2">
            <Button tam="lg" disabled={enviando || filas.every((f) => !(Number(f.recibida) > 0))} onClick={recibir}>{enviando ? 'Guardando…' : 'Confirmar recepción'}</Button>
            <Button tam="lg" variante="secundario" onClick={cancelar}>Cancelar lista</Button>
          </div>
        </div>
      ) : (
        <Card titulo="Renglones">
          <ul className="divide-y divide-gray-100 text-sm">
            {c.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{i.producto.nombre}</span>
                <span className="text-gray-600">
                  {i.cantidadPedida > 0 && <>pidió {i.cantidadPedida} · </>}llegó <b>{i.cantidadRecibida}</b>
                  {i.costo != null && <> · costo {money(i.costo)} c/u</>}
                </span>
              </li>
            ))}
          </ul>
          {c.nota && <p className="mt-3 text-sm text-gray-600">Nota: {c.nota}</p>}
        </Card>
      )}
    </>
  );
}

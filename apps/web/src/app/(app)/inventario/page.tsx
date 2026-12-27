'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fechaHora, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, Cargando, ErrorMsg, Field, Input, Modal, Select, Tabla, Td, Titulo } from '@/components/ui';

interface Compra {
  id: string;
  folio: number;
  proveedor: string | null;
  estado: 'BORRADOR' | 'RECIBIDA' | 'CANCELADA';
  creadaEn: string;
  recibidaEn: string | null;
  creadaPor: { nombre: string };
  _count: { items: number };
}
interface Sugerido { id: string; nombre: string; sku: string | null; stock: number; sugerida: number }
interface Mov {
  id: string;
  tipo: 'ENTRADA' | 'AJUSTE' | 'VENTA' | 'DEVOLUCION' | 'ENTREGA';
  cantidad: number;
  stockDespues: number;
  costo: string | null;
  nota: string | null;
  creadoEn: string;
  producto: { nombre: string; sku: string | null };
  usuario: { nombre: string };
  compra: { folio: number } | null;
  venta: { folio: number; cliente?: { nombre: string } | null } | null;
}
interface Producto { id: string; nombre: string; stock: number }

const TONO_ESTADO = { BORRADOR: 'ambar', RECIBIDA: 'verde', CANCELADA: 'gris' } as const;
const TXT_ESTADO = { BORRADOR: 'por recibir', RECIBIDA: 'recibida', CANCELADA: 'cancelada' } as const;
const TXT_TIPO = { ENTRADA: 'Entrada', AJUSTE: 'Ajuste', VENTA: 'Venta', DEVOLUCION: 'Devolución', ENTREGA: 'Entrega' } as const;

/** Inventario del dueño: surtido (lista antes de comprar), entradas a bodega, ajustes y bitácora. */
export default function Inventario() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'surtido' | 'movimientos'>('surtido');
  const compras = useQuery({ queryKey: ['compras'], queryFn: () => api<Compra[]>('/compras') });
  const sugeridos = useQuery({ queryKey: ['inv-sugerido'], queryFn: () => api<Sugerido[]>('/inventario/sugerido') });
  const [fProd, setFProd] = useState('');
  const [fTipo, setFTipo] = useState('');
  const [fDesde, setFDesde] = useState('');
  const [fHasta, setFHasta] = useState('');
  const qs = new URLSearchParams();
  if (fProd) qs.set('productoId', fProd);
  if (fTipo) qs.set('tipo', fTipo);
  if (fDesde) qs.set('desde', fDesde);
  if (fHasta) qs.set('hasta', fHasta);
  const movs = useQuery({ queryKey: ['inv-movs', fProd, fTipo, fDesde, fHasta], queryFn: () => api<Mov[]>(`/inventario/movimientos?${qs.toString()}`), enabled: tab === 'movimientos' });

  function detalle(m: Mov) {
    return [
      m.compra ? `Entrada #${m.compra.folio}` : m.venta ? `Venta #${m.venta.folio}${m.venta.cliente ? ` · ${m.venta.cliente.nombre}` : ''}` : '',
      m.costo ? `costo ${money(m.costo)}` : '',
      m.nota ?? '',
    ].filter(Boolean).join(' · ');
  }
  function exportarCsv() {
    const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const filas = [['Fecha', 'Producto', 'Movimiento', 'Cantidad', 'Quedó en', 'Quién', 'Detalle'].map(q).join(',')];
    for (const m of movs.data ?? []) filas.push([fechaHora(m.creadoEn), m.producto.nombre, TXT_TIPO[m.tipo], m.cantidad, m.stockDespues, m.usuario.nombre, detalle(m)].map(q).join(','));
    const url = URL.createObjectURL(new Blob(['\uFEFF' + filas.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bitacora-inventario.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  const prods = useQuery({ queryKey: ['productos-todos'], queryFn: () => api<Producto[]>('/productos?todos=1') });

  const [ajustando, setAjustando] = useState(false);
  const [aj, setAj] = useState({ productoId: '', stockNuevo: '', motivo: '' });
  const [error, setError] = useState<unknown>();
  const actual = prods.data?.find((p) => p.id === aj.productoId);

  async function ajustar() {
    setError(undefined);
    try {
      await api('/inventario/ajuste', { body: { productoId: aj.productoId, stockNuevo: Number(aj.stockNuevo), motivo: aj.motivo.trim() } });
      setAjustando(false);
      void qc.invalidateQueries();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <Titulo
        acciones={
          <>
            <Link href="/inventario/nueva" className="inline-flex min-h-[44px] items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 sm:min-h-0 sm:py-2">+ Lista de surtido</Link>
            <Link href="/inventario/nueva?modo=entrada" className="inline-flex min-h-[44px] items-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium hover:bg-gray-50 sm:min-h-0 sm:py-2">Entrada directa</Link>
            <Button variante="secundario" onClick={() => { setAj({ productoId: '', stockNuevo: '', motivo: '' }); setError(undefined); setAjustando(true); }}>Ajustar stock</Button>
          </>
        }
      >
        Inventario
      </Titulo>

      <div className="mb-4 flex gap-2">
        {(['surtido', 'movimientos'] as const).map((t) => (
          <Button key={t} tam="sm" variante={tab === t ? 'primario' : 'secundario'} onClick={() => setTab(t)}>{t === 'surtido' ? 'Surtido y entradas' : 'Movimientos'}</Button>
        ))}
      </div>

      {tab === 'surtido' && (
        <div className="space-y-4">
          {sugeridos.data && sugeridos.data.length > 0 && (
            <Alerta tono="ambar">
              <b>{sugeridos.data.length} producto(s) con poco stock:</b>{' '}
              {sugeridos.data.slice(0, 6).map((s) => `${s.nombre} (${s.stock})`).join(', ')}
              {sugeridos.data.length > 6 ? '…' : ''}{' '}
              <Link href="/inventario/nueva?sugeridos=1" className="font-medium underline">Armar lista con lo que falta</Link>
            </Alerta>
          )}
          <ErrorMsg e={compras.error} />
          {compras.isLoading && <Cargando />}
          <Card titulo="Listas de surtido y entradas" className="!p-0">
            <Tabla cabeceras={['Folio', 'Estado', 'Proveedor', 'Renglones', 'Creada', 'Recibida', '']} vacio={compras.data?.length === 0 ? 'Aún no hay listas ni entradas. Crea una lista antes de ir a comprar, o registra una entrada directa.' : undefined}>
              {compras.data?.map((c) => (
                <tr key={c.id}>
                  <Td>#{c.folio}</Td>
                  <Td><Badge tono={TONO_ESTADO[c.estado]}>{TXT_ESTADO[c.estado]}</Badge></Td>
                  <Td>{c.proveedor ?? '—'}</Td>
                  <Td>{c._count.items}</Td>
                  <Td>{fechaHora(c.creadaEn)}</Td>
                  <Td>{c.recibidaEn ? fechaHora(c.recibidaEn) : '—'}</Td>
                  <Td><Link href={`/inventario/${c.id}`} className="text-brand-700 hover:underline">{c.estado === 'BORRADOR' ? 'Recibir' : 'Ver'}</Link></Td>
                </tr>
              ))}
            </Tabla>
          </Card>
        </div>
      )}

      {tab === 'movimientos' && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Select value={fProd} onChange={(e) => setFProd(e.target.value)}>
              <option value="">Todos los productos</option>
              {prods.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </Select>
            <Select value={fTipo} onChange={(e) => setFTipo(e.target.value)}>
              <option value="">Todos los tipos</option>
              {Object.entries(TXT_TIPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Input type="date" value={fDesde} onChange={(e) => setFDesde(e.target.value)} aria-label="Desde" />
            <Input type="date" value={fHasta} onChange={(e) => setFHasta(e.target.value)} aria-label="Hasta" />
            <Button variante="secundario" onClick={exportarCsv} disabled={!movs.data?.length}>Descargar CSV</Button>
          </div>
          <p className="mb-2 text-xs text-gray-500">La bitácora no se puede editar ni borrar. Muestra los últimos 500 movimientos del filtro.</p>
          <ErrorMsg e={movs.error} />
          {movs.isLoading && <Cargando />}
          <Card className="!p-0">
            <Tabla cabeceras={['Fecha', 'Producto', 'Movimiento', 'Cantidad', 'Quedó en', 'Quién', 'Detalle']} vacio={movs.data?.length === 0 ? 'Sin movimientos todavía' : undefined}>
              {movs.data?.map((m) => (
                <tr key={m.id}>
                  <Td>{fechaHora(m.creadoEn)}</Td>
                  <Td>{m.producto.nombre}</Td>
                  <Td><Badge tono={m.tipo === 'ENTRADA' ? 'verde' : m.tipo === 'AJUSTE' ? 'ambar' : m.tipo === 'VENTA' || m.tipo === 'ENTREGA' ? 'azul' : 'gris'}>{TXT_TIPO[m.tipo]}</Badge></Td>
                  <Td className={m.cantidad < 0 ? 'text-red-700' : 'text-green-700'}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</Td>
                  <Td>{m.stockDespues}</Td>
                  <Td>{m.usuario.nombre}</Td>
                  <Td>{detalle(m)}</Td>
                </tr>
              ))}
            </Tabla>
          </Card>
        </>
      )}

      <Modal abierto={ajustando} titulo="Ajustar stock (conteo físico)" onCerrar={() => setAjustando(false)}>
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Para corregir el inventario cuando lo contaste y no coincide. Si llegó mercancía, usa una entrada.</p>
          <Field label="Producto">
            <Select value={aj.productoId} onChange={(e) => setAj({ ...aj, productoId: e.target.value, stockNuevo: String(prods.data?.find((p) => p.id === e.target.value)?.stock ?? '') })}>
              <option value="">Elige…</option>
              {prods.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre} (hay {p.stock})</option>)}
            </Select>
          </Field>
          <Field label="Cantidad real contada" hint={actual ? `El sistema tiene ${actual.stock}` : undefined}>
            <Input type="number" min="0" value={aj.stockNuevo} onChange={(e) => setAj({ ...aj, stockNuevo: e.target.value })} />
          </Field>
          <Field label="Motivo"><Input value={aj.motivo} onChange={(e) => setAj({ ...aj, motivo: e.target.value })} placeholder="Ej. conteo físico, mueble dañado" /></Field>
          <ErrorMsg e={error} />
          <Button className="w-full" disabled={!aj.productoId || aj.stockNuevo === '' || aj.motivo.trim().length < 3} onClick={ajustar}>Guardar ajuste</Button>
        </div>
      </Modal>
    </>
  );
}

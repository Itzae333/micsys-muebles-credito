'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { esAdmin } from '@muebles/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Badge, Button, Card, Cargando, Dinero, ErrorMsg, Field, Input, Modal, Tabla, Td, Titulo } from '@/components/ui';

interface Producto { id: string; nombre: string; sku: string | null; costo?: string; precioContado: string; precioCredito: string; stock: number; activo: boolean }
const vacio = { nombre: '', sku: '', costo: '', precioContado: '', precioCredito: '', stock: '0' };

export default function Productos() {
  const { usuario } = useAuth();
  const admin = usuario ? esAdmin(usuario.rol) : false;
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['productos-todos'], queryFn: () => api<Producto[]>('/productos?todos=1') });
  const [edit, setEdit] = useState<Producto | 'nuevo' | null>(null);
  const [f, setF] = useState(vacio);
  const [error, setError] = useState<unknown>();

  function abrir(p: Producto | 'nuevo') {
    setError(undefined);
    setEdit(p);
    setF(p === 'nuevo' ? vacio : { nombre: p.nombre, sku: p.sku ?? '', costo: String(Number(p.costo ?? 0)), precioContado: String(Number(p.precioContado)), precioCredito: String(Number(p.precioCredito)), stock: String(p.stock) });
  }
  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    const body = { nombre: f.nombre.trim(), sku: f.sku.trim() || null, costo: Number(f.costo), precioContado: Number(f.precioContado), precioCredito: Number(f.precioCredito), ...(edit === 'nuevo' ? { stock: Number(f.stock) } : {}) };
    try {
      await api(edit === 'nuevo' ? '/productos' : `/productos/${(edit as Producto).id}`, { method: edit === 'nuevo' ? 'POST' : 'PATCH', body });
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['productos-todos'] });
      void qc.invalidateQueries({ queryKey: ['productos'] });
    } catch (err) {
      setError(err);
    }
  }
  async function alternar(p: Producto) {
    await api(`/productos/${p.id}`, { method: 'PATCH', body: { activo: !p.activo } });
    void qc.invalidateQueries({ queryKey: ['productos-todos'] });
  }
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <Titulo acciones={admin && <Button onClick={() => abrir('nuevo')}>+ Nuevo producto</Button>}>Productos</Titulo>
      <ErrorMsg e={q.error} />
      {q.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={admin ? ['Producto', 'Costo', 'Contado', 'A crédito', 'Veces el costo', 'Stock', ''] : ['Producto', 'Contado', 'A crédito', 'Stock', '']} vacio={q.data?.length === 0 ? 'Sin productos' : undefined}>
          {q.data?.map((p) => (
            <tr key={p.id} className={p.activo ? '' : 'text-gray-400'}>
              <Td>{p.nombre}{p.sku && <span className="ml-1 text-xs text-gray-500">({p.sku})</span>}{!p.activo && <Badge>inactivo</Badge>}</Td>
              {admin && <Td><Dinero v={p.costo ?? 0} /></Td>}
              <Td><Dinero v={p.precioContado} /></Td>
              <Td><Dinero v={p.precioCredito} /></Td>
              {admin && <Td>{Number(p.costo) > 0 ? `${(Number(p.precioCredito) / Number(p.costo)).toFixed(1)}×` : '—'}</Td>}
              <Td><Badge tono={p.stock === 0 ? 'rojo' : p.stock < 3 ? 'ambar' : 'verde'}>{p.stock}</Badge></Td>
              <Td className="space-x-2 whitespace-nowrap text-right">{admin && (<><button className="text-brand-700 hover:underline" onClick={() => abrir(p)}>Editar</button><button className="text-gray-600 hover:underline" onClick={() => alternar(p)}>{p.activo ? 'Desactivar' : 'Activar'}</button></>)}</Td>
            </tr>
          ))}
        </Tabla>
      </Card>
      <Modal abierto={!!edit} titulo={edit === 'nuevo' ? 'Nuevo producto' : 'Editar producto'} onCerrar={() => setEdit(null)}>
        <form onSubmit={guardar} className="space-y-3">
          <Field label="Nombre"><Input required value={f.nombre} onChange={set('nombre')} /></Field>
          <Field label="Código (opcional)"><Input value={f.sku} onChange={set('sku')} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Costo"><Input type="number" step="0.01" min="0" required value={f.costo} onChange={set('costo')} /></Field>
            <Field label="Contado"><Input type="number" step="0.01" min="0" required value={f.precioContado} onChange={set('precioContado')} /></Field>
            <Field label="A crédito"><Input type="number" step="0.01" min="0" required value={f.precioCredito} onChange={set('precioCredito')} /></Field>
          </div>
          {edit === 'nuevo' ? (
            <Field label="Existencias iniciales"><Input type="number" min="0" value={f.stock} onChange={set('stock')} /></Field>
          ) : (
            <p className="text-sm text-gray-600">Existencias: <b>{(edit as Producto | null)?.stock}</b>. Para sumar mercancía usa <a className="text-brand-700 underline" href="/inventario">Inventario</a>.</p>
          )}
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Guardar</Button>
        </form>
      </Modal>
    </>
  );
}

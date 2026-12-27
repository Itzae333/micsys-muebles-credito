'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button, Card, ErrorMsg, Field, Input, Select, Titulo } from '@/components/ui';

interface Producto { id: string; nombre: string; sku: string | null; stock: number; costo: string }
interface Linea { productoId: string; cantidad: string; costo: string }

/**
 * Dos usos en una pantalla:
 *  - Lista de surtido (antes de ir a comprar): producto y cuánto piensas llevar.
 *  - Entrada directa (?modo=entrada): ya llegó mercancía; se anota producto por producto con su costo.
 */
export default function NuevaCompra() {
  const router = useRouter();
  const [entrada, setEntrada] = useState(false);
  const prods = useQuery({ queryKey: ['productos-todos'], queryFn: () => api<Producto[]>('/productos?todos=1') });
  const [lineas, setLineas] = useState<Linea[]>([{ productoId: '', cantidad: '1', costo: '' }]);
  const [proveedor, setProveedor] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setEntrada(q.get('modo') === 'entrada');
    if (q.get('sugeridos') === '1') {
      void api<Array<{ id: string; sugerida: number; costo: string }>>('/inventario/sugerido').then((s) => {
        if (s.length) setLineas(s.map((x) => ({ productoId: x.id, cantidad: String(x.sugerida), costo: '' })));
      });
    }
  }, []);

  const cambiar = (i: number, v: Partial<Linea>) => setLineas(lineas.map((l, j) => (j === i ? { ...l, ...v } : l)));
  const validas = lineas.filter((l) => l.productoId && Number(l.cantidad) > 0);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (validas.length === 0) return setError(new Error('Agrega al menos un producto con cantidad'));
    setEnviando(true);
    try {
      const base = { proveedor: proveedor.trim() || null, nota: nota.trim() || null };
      const c = await api<{ id: string }>(entrada ? '/inventario/entrada' : '/compras', {
        body: {
          ...base,
          items: validas.map((l) => ({ productoId: l.productoId, cantidad: Number(l.cantidad), ...(entrada && l.costo !== '' ? { costo: Number(l.costo) } : {}) })),
        },
      });
      router.replace(`/inventario/${c.id}`);
    } catch (err) {
      setError(err);
      setEnviando(false);
    }
  }

  return (
    <>
      <Titulo>{entrada ? 'Entrada de mercancía' : 'Lista de surtido'}</Titulo>
      <p className="mb-4 text-sm text-gray-600">
        {entrada
          ? 'Ya llegó la mercancía a la bodega: anota producto por producto lo que recibiste. Se suma al stock al guardar.'
          : 'Arma lo que piensas comprar. No cambia el stock; cuando llegue la mercancía abres la lista, ajustas lo que de verdad llegó y la recibes.'}
      </p>
      <form onSubmit={enviar} className="space-y-4">
        <Card titulo="Productos">
          <div className="space-y-3">
            {lineas.map((l, i) => (
              <div key={i} className="grid grid-cols-12 items-end gap-2">
                <div className="col-span-12 sm:col-span-6">
                  <Select value={l.productoId} onChange={(e) => cambiar(i, { productoId: e.target.value })} aria-label="Producto">
                    <option value="">Producto…</option>
                    {prods.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre} (hay {p.stock})</option>)}
                  </Select>
                </div>
                <div className="col-span-4 sm:col-span-2"><Input type="number" min="1" value={l.cantidad} onChange={(e) => cambiar(i, { cantidad: e.target.value })} aria-label="Cantidad" placeholder="Cant." /></div>
                {entrada && <div className="col-span-6 sm:col-span-3"><Input type="number" step="0.01" min="0" value={l.costo} onChange={(e) => cambiar(i, { costo: e.target.value })} aria-label="Costo unitario" placeholder="Costo c/u" /></div>}
                <div className="col-span-2 text-right sm:col-span-1">
                  {lineas.length > 1 && <button type="button" aria-label="Quitar" className="min-h-[44px] px-2 text-brand-700 sm:min-h-0" onClick={() => setLineas(lineas.filter((_, j) => j !== i))}>✕</button>}
                </div>
              </div>
            ))}
            <Button type="button" variante="secundario" tam="sm" onClick={() => setLineas([...lineas, { productoId: '', cantidad: '1', costo: '' }])}>+ Agregar producto</Button>
          </div>
        </Card>
        <Card titulo="Datos">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Proveedor (opcional)"><Input value={proveedor} onChange={(e) => setProveedor(e.target.value)} /></Field>
            <Field label="Nota (opcional)"><Input value={nota} onChange={(e) => setNota(e.target.value)} /></Field>
          </div>
        </Card>
        <ErrorMsg e={error} />
        <Button type="submit" tam="lg" disabled={enviando} className="w-full sm:w-auto">{enviando ? 'Guardando…' : entrada ? 'Registrar entrada' : 'Guardar lista'}</Button>
      </form>
    </>
  );
}

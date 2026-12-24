'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { puedeVender } from '@muebles/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fecha } from '@/lib/format';
import { ClienteForm } from '@/components/cliente-form';
import type { Cliente } from '@/components/cliente-form';
import { Badge, Button, Card, Cargando, Dinero, ErrorMsg, Modal, Tabla, Td, Titulo, tonoVenta } from '@/components/ui';

type Detalle = Cliente & { ventas: Array<{ id: string; folio: number; fecha: string; total: string; saldo: string; estado: string }> };

export default function ClienteDetalle() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useAuth();
  const [editar, setEditar] = useState(false);
  const q = useQuery({ queryKey: ['cliente', id], queryFn: () => api<Detalle>(`/clientes/${id}`) });
  const c = q.data;
  if (q.isLoading) return <Cargando />;
  if (!c) return <ErrorMsg e={q.error} />;
  const mapa = c.lat != null ? `${c.lat},${c.lng}` : encodeURIComponent(c.domicilio);
  return (
    <>
      <Titulo acciones={usuario && puedeVender(usuario.rol) && <Button variante="secundario" onClick={() => setEditar(true)}>Editar</Button>}>{c.nombre}</Titulo>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card titulo="Datos">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-gray-500">Teléfono</dt><dd>{c.telefono ?? '—'}</dd></div>
            <div><dt className="text-xs text-gray-500">Domicilio</dt><dd>{c.domicilio}{c.referenciaDomicilio && <span className="block text-gray-500">{c.referenciaDomicilio}</span>}<a className="text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${mapa}`}>Ver en mapa</a></dd></div>
            <div><dt className="text-xs text-gray-500">Aval</dt><dd>{c.avalNombre ?? '—'} {c.avalTelefono}</dd></div>
            {c.notas && <div><dt className="text-xs text-gray-500">Notas</dt><dd>{c.notas}</dd></div>}
          </dl>
        </Card>
        <Card titulo="Compras a crédito" className="lg:col-span-2">
          <Tabla cabeceras={['Venta', 'Fecha', 'Total', 'Saldo', 'Estado']} vacio={c.ventas.length ? undefined : 'Aún no tiene compras'}>
            {c.ventas.map((v) => (
              <tr key={v.id}>
                <Td><Link className="text-brand-700 hover:underline" href={`/ventas/${v.id}`}>#{v.folio}</Link></Td>
                <Td>{fecha(v.fecha)}</Td>
                <Td><Dinero v={v.total} /></Td>
                <Td><Dinero v={v.saldo} /></Td>
                <Td><Badge tono={tonoVenta(v.estado)}>{v.estado.toLowerCase()}</Badge></Td>
              </tr>
            ))}
          </Tabla>
        </Card>
      </div>
      <Modal abierto={editar} titulo="Editar cliente" onCerrar={() => setEditar(false)}>
        <ClienteForm inicial={c} onGuardado={() => { setEditar(false); void q.refetch(); }} />
      </Modal>
    </>
  );
}

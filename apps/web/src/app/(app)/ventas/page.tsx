'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { puedeVender } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fecha } from '@/lib/format';
import { Badge, Card, Cargando, Dinero, ErrorMsg, Input, Select, Tabla, Td, Titulo, tonoVenta } from '@/components/ui';

interface Venta {
  id: string;
  folio: number;
  fecha: string;
  total: string;
  saldo: string;
  estado: string;
  numPagos: number;
  montoPago: string;
  periodicidad: string;
  cliente: { nombre: string };
  vendedor: { nombre: string };
  cobrador: { nombre: string } | null;
  entregadaEn: string | null;
}

export default function Ventas() {
  const { usuario } = useAuth();
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [entrega, setEntrega] = useState('');
  const lista = useQuery({ queryKey: ['ventas', q, estado, entrega], queryFn: () => api<Venta[]>(`/ventas${qs({ q, estado, entrega })}`) });

  return (
    <>
      <Titulo acciones={usuario && puedeVender(usuario.rol) && <Link href="/ventas/nueva" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">+ Nueva venta</Link>}>
        Ventas a crédito
      </Titulo>
      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <Input placeholder="Buscar por cliente o folio…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:col-span-2" />
        <Select value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          <option value="ACTIVA">Activas</option>
          <option value="LIQUIDADA">Liquidadas</option>
          <option value="RECUPERADA">Recuperadas</option>
          <option value="CANCELADA">Canceladas</option>
        </Select>
        <Select value={entrega} onChange={(e) => setEntrega(e.target.value)}>
          <option value="">Entrega: todas</option>
          <option value="PENDIENTE">Por entregar</option>
          <option value="ENTREGADA">Entregadas</option>
        </Select>
      </div>
      <ErrorMsg e={lista.error} />
      {lista.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={['Folio', 'Fecha', 'Cliente', 'Vendedor', 'Cobrador', 'Plan', 'Total', 'Saldo', 'Estado']} vacio={lista.data?.length === 0 ? 'No hay ventas' : undefined}>
          {lista.data?.map((v) => (
            <tr key={v.id} className="hover:bg-gray-50">
              <Td><Link className="font-medium text-brand-700 hover:underline" href={`/ventas/${v.id}`}>#{v.folio}</Link></Td>
              <Td>{fecha(v.fecha)}</Td>
              <Td>{v.cliente.nombre}</Td>
              <Td>{v.vendedor.nombre}</Td>
              <Td>{v.cobrador?.nombre ?? '—'}</Td>
              <Td className="whitespace-nowrap">{v.numPagos} × <Dinero v={v.montoPago} /> <span className="text-xs text-gray-500">{v.periodicidad.toLowerCase()}</span></Td>
              <Td><Dinero v={v.total} /></Td>
              <Td><Dinero v={v.saldo} /></Td>
              <Td><Badge tono={tonoVenta(v.estado)}>{v.estado.toLowerCase()}</Badge>{v.estado === 'ACTIVA' && !v.entregadaEn && <Badge tono="ambar">por entregar</Badge>}</Td>
            </tr>
          ))}
        </Tabla>
      </Card>
    </>
  );
}

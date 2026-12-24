'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { puedeVender } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fecha } from '@/lib/format';
import { Badge, Card, Cargando, Dinero, ErrorMsg, Input, Select, Tabla, Td, Titulo, tonoCotizacion } from '@/components/ui';

interface Cotizacion {
  id: string;
  folio: number;
  fecha: string;
  vigenteHasta: string;
  nombreCliente: string;
  total: string;
  numPagos: number;
  montoPago: string;
  periodicidad: string;
  estadoEfectivo: string;
  vendedor: { nombre: string };
  venta: { id: string; folio: number } | null;
}

export default function Cotizaciones() {
  const { usuario } = useAuth();
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const lista = useQuery({ queryKey: ['cotizaciones', q, estado], queryFn: () => api<Cotizacion[]>(`/cotizaciones${qs({ q, estado })}`) });

  return (
    <>
      <Titulo acciones={usuario && puedeVender(usuario.rol) && <Link href="/cotizaciones/nueva" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">+ Nueva cotización</Link>}>
        Cotizaciones
      </Titulo>
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <Input placeholder="Buscar por cliente o folio…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:col-span-2" />
        <Select value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todas</option>
          <option value="VIGENTE">Vigentes</option>
          <option value="VENCIDA">Vencidas</option>
          <option value="CONVERTIDA">Convertidas en venta</option>
          <option value="CANCELADA">Canceladas</option>
        </Select>
      </div>
      <ErrorMsg e={lista.error} />
      {lista.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={['Folio', 'Fecha', 'Cliente', 'Vendedor', 'Plan', 'Total', 'Vigencia', 'Estado']} vacio={lista.data?.length === 0 ? 'No hay cotizaciones' : undefined}>
          {lista.data?.map((c) => (
            <tr key={c.id} className="hover:bg-gray-50">
              <Td><Link className="font-medium text-brand-700 hover:underline" href={`/cotizaciones/${c.id}`}>#{c.folio}</Link></Td>
              <Td>{fecha(c.fecha)}</Td>
              <Td>{c.nombreCliente}</Td>
              <Td>{c.vendedor.nombre}</Td>
              <Td className="whitespace-nowrap">{c.numPagos} × <Dinero v={c.montoPago} /> <span className="text-xs text-gray-500">{c.periodicidad.toLowerCase()}</span></Td>
              <Td><Dinero v={c.total} /></Td>
              <Td>{fecha(c.vigenteHasta)}</Td>
              <Td>
                <Badge tono={tonoCotizacion(c.estadoEfectivo)}>{c.estadoEfectivo.toLowerCase()}</Badge>
                {c.venta && <Link href={`/ventas/${c.venta.id}`} className="ml-2 text-xs text-brand-700 hover:underline">venta #{c.venta.folio}</Link>}
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>
    </>
  );
}

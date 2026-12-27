'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fechaHora } from '@/lib/format';
import { Card, Cargando, Dinero, ErrorMsg, Tabla, Td, Titulo } from '@/components/ui';

interface Detalle {
  fecha: string;
  montoRegistrado: string;
  montoEntregado: string;
  gastos: string;
  gastosAplicados: Array<{ id: string; categoria: string; monto: string; nota: string | null }>;
  diferencia: string;
  reembolso: boolean;
  nota: string | null;
  cobrador: { nombre: string };
  recibidaPor: { nombre: string } | null;
  abonos: Array<{
    id: string;
    folioRecibo: number;
    fecha: string;
    monto: string;
    pagadoPor: string;
    tipo: string;
    venta: { folio: number; cliente: { nombre: string } };
  }>;
}

export default function DetalleCorte() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['rend', id], queryFn: () => api<Detalle>(`/rendiciones/${id}`) });
  const r = q.data;
  if (q.isLoading) return <Cargando />;
  if (!r) return <ErrorMsg e={q.error} />;
  return (
    <>
      <Titulo>Corte de {r.cobrador.nombre}</Titulo>
      <Card className="mb-4">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-gray-500">Fecha</dt>
            <dd>{fechaHora(r.fecha)}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Registrado</dt>
            <dd>
              <Dinero v={r.montoRegistrado} />
            </dd>
          </div>
          {Number(r.gastos) > 0 && (
            <div>
              <dt className="text-xs text-gray-500">Gastos descontados</dt>
              <dd>− <Dinero v={r.gastos} /></dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-gray-500">{r.reembolso ? 'Reembolsado a la persona' : 'Entregado'}</dt>
            <dd>
              <Dinero v={r.montoEntregado} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Diferencia</dt>
            <dd className={(r.reembolso ? Number(r.diferencia) > 0 : Number(r.diferencia) < 0) ? 'font-semibold text-red-700' : ''}>
              <Dinero v={r.diferencia} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Recibió</dt>
            <dd>{r.recibidaPor?.nombre ?? '—'}</dd>
          </div>
          {r.nota && (
            <div className="col-span-2">
              <dt className="text-xs text-gray-500">Nota</dt>
              <dd>{r.nota}</dd>
            </div>
          )}
        </dl>
      </Card>
      {r.gastosAplicados.length > 0 && (
        <Card titulo="Gastos descontados" className="mb-4">
          <ul className="space-y-1 text-sm">
            {r.gastosAplicados.map((g) => <li key={g.id} className="flex justify-between"><span>{g.categoria.toLowerCase()}{g.nota ? ` · ${g.nota}` : ''}</span><Dinero v={g.monto} /></li>)}
          </ul>
        </Card>
      )}
      <Card titulo="Cobros incluidos" className="!p-0">
        <Tabla cabeceras={['Recibo', 'Fecha', 'Cliente', 'Venta', 'Pagó', 'Monto']}>
          {r.abonos.map((a) => (
            <tr key={a.id}>
              <Td>
                <Link target="_blank" href={`/recibo/${a.id}`} className="text-brand-700 hover:underline">
                  #{a.folioRecibo}
                </Link>
                {a.tipo === 'ENGANCHE' ? ' (enganche)' : ''}
              </Td>
              <Td>{fechaHora(a.fecha)}</Td>
              <Td>{a.venta.cliente.nombre}</Td>
              <Td>#{a.venta.folio}</Td>
              <Td>{a.pagadoPor}</Td>
              <Td>
                <Dinero v={a.monto} />
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>
    </>
  );
}

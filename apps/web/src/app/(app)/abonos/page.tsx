'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { esAdmin } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fechaHora, hoyISO, money } from '@/lib/format';
import { Badge, Card, Cargando, Dinero, ErrorMsg, Input, Select, Stat, Tabla, Td, Titulo } from '@/components/ui';

interface Abono {
  id: string;
  folioRecibo: number;
  fecha: string;
  monto: string;
  tipo: string;
  metodo: string;
  pagadoPor: string;
  anulado: boolean;
  rendicionId: string | null;
  venta: { id: string; folio: number; cliente: { nombre: string } };
  cobradoPor: { id: string; nombre: string };
}

/** Historial de cobros: quién pagó, quién lo recibió y si ya se entregó (corte). */
export default function Abonos() {
  const { usuario } = useAuth();
  const admin = usuario ? esAdmin(usuario.rol) : false;
  const hoy = hoyISO();
  const [desde, setDesde] = useState(hoy.slice(0, 8) + '01');
  const [hasta, setHasta] = useState(hoy);
  const [cobradorId, setCobradorId] = useState('');
  const q = useQuery({
    queryKey: ['abonos', desde, hasta, cobradorId],
    queryFn: () => api<{ items: Abono[]; total: number }>(`/abonos${qs({ desde, hasta, cobradorId })}`),
  });
  const users = useQuery({
    queryKey: ['usuarios-basico'],
    queryFn: () => api<Array<{ id: string; nombre: string }>>('/usuarios/basico'),
    enabled: admin,
  });
  const sinRendir = q.data?.items.filter((a) => !a.rendicionId).reduce((s, a) => s + Number(a.monto), 0) ?? 0;

  return (
    <>
      <Titulo>Cobros recibidos</Titulo>
      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <Input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
        <Input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
        {admin && (
          <Select value={cobradorId} onChange={(e) => setCobradorId(e.target.value)}>
            <option value="">Todos los cobradores</option>
            {users.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat etiqueta="Total cobrado" valor={money(q.data?.total)} tono="ok" nota={`${q.data?.items.length ?? 0} cobros`} />
        <Stat etiqueta="Sin entregar (sin corte)" valor={money(sinRendir)} tono={sinRendir > 0 ? 'alerta' : 'neutro'} />
      </div>
      <ErrorMsg e={q.error} />
      {q.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla
          cabeceras={['Recibo', 'Fecha', 'Cliente', 'Venta', 'Quién pagó', 'Lo recibió', 'Monto', 'Corte']}
          vacio={q.data?.items.length === 0 ? 'Sin cobros en este periodo' : undefined}
        >
          {q.data?.items.map((a) => (
            <tr key={a.id}>
              <Td>
                <Link target="_blank" href={`/recibo/${a.id}`} className="text-brand-700 hover:underline">
                  #{a.folioRecibo}
                </Link>
                {a.tipo === 'ENGANCHE' && <Badge tono="azul">enganche</Badge>}
              </Td>
              <Td className="whitespace-nowrap">{fechaHora(a.fecha)}</Td>
              <Td>{a.venta.cliente.nombre}</Td>
              <Td>
                <Link href={`/ventas/${a.venta.id}`} className="text-brand-700 hover:underline">
                  #{a.venta.folio}
                </Link>
              </Td>
              <Td>{a.pagadoPor}</Td>
              <Td>{a.cobradoPor.nombre}</Td>
              <Td>
                <Dinero v={a.monto} />
              </Td>
              <Td>
                {a.rendicionId ? (
                  <Link href={`/rendiciones/${a.rendicionId}`}>
                    <Badge tono="verde">entregado</Badge>
                  </Link>
                ) : (
                  <Badge tono="ambar">pendiente</Badge>
                )}
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>
    </>
  );
}

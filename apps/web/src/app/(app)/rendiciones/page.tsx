'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { esAdmin } from '@muebles/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fechaHora, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, Cargando, Dinero, ErrorMsg, Field, Input, Modal, Tabla, Td, Textarea, Titulo } from '@/components/ui';

interface Pend {
  cobrador: { id: string; nombre: string };
  total: number;
  gastos: number;
  gastosPendientes: number;
  aEntregar: number;
  aEntregarDiferido: number;
  abonos: number;
  enganches: number;
  desde: string;
}
interface Rend {
  id: string;
  fecha: string;
  montoRegistrado: string;
  montoEntregado: string;
  diferencia: string;
  reembolso: boolean;
  nota: string | null;
  cobrador: { nombre: string };
  recibidaPor: { nombre: string } | null;
  _count: { abonos: number };
}

/** Cortes: el dinero que cada cobrador/vendedor trae en la calle vs. lo que entrega. */
export default function Rendiciones() {
  const { usuario } = useAuth();
  const admin = usuario ? esAdmin(usuario.rol) : false;
  const qc = useQueryClient();
  const pend = useQuery({ queryKey: ['rend-pend'], queryFn: () => api<Pend[]>('/rendiciones/pendientes') });
  const hist = useQuery({ queryKey: ['rend-hist'], queryFn: () => api<Rend[]>('/rendiciones') });
  const [corte, setCorte] = useState<Pend | null>(null);
  const [entregado, setEntregado] = useState('');
  const [modo, setModo] = useState<'REEMBOLSAR' | 'DIFERIR'>('REEMBOLSAR');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);

  // aEntregar < 0: los gastos aprobados superan lo cobrado y la empresa le debe a la persona.
  const debemos = !!corte && corte.aEntregar < 0;
  const reembolsa = debemos && modo === 'REEMBOLSAR';
  const esperado = !corte ? 0 : reembolsa ? -corte.aEntregar : debemos ? corte.aEntregarDiferido : corte.aEntregar;
  const dif = Number(entregado || 0) - esperado; // positivo: de más; negativo: de menos
  function elegirModo(m: 'REEMBOLSAR' | 'DIFERIR') {
    setModo(m);
    if (corte) setEntregado(String(m === 'REEMBOLSAR' ? -corte.aEntregar : corte.aEntregarDiferido));
  }

  async function hacerCorte() {
    if (!corte) return;
    setEnviando(true);
    setError(undefined);
    try {
      await api('/rendiciones', { body: { cobradorId: corte.cobrador.id, montoEntregado: Number(entregado), modo: debemos ? modo : undefined, nota: nota || undefined } });
      setCorte(null);
      void qc.invalidateQueries({ queryKey: ['rend-pend'] });
      void qc.invalidateQueries({ queryKey: ['rend-hist'] });
    } catch (e) {
      setError(e);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <Titulo>Cortes de caja</Titulo>
      <ErrorMsg e={pend.error} />
      <Card titulo="Dinero pendiente de entregar" className="mb-4">
        {pend.isLoading && <Cargando />}
        <Tabla
          cabeceras={['Persona', 'Cobros', 'Desde', 'Cobrado', 'Gastos', 'A entregar', '']}
          vacio={pend.data?.length === 0 ? '✓ Todo el dinero cobrado ya fue entregado' : undefined}
        >
          {pend.data?.map((p) => (
            <tr key={p.cobrador.id}>
              <Td>{p.cobrador.nombre}</Td>
              <Td>
                {p.abonos}
                {p.enganches > 0 && <span className="text-xs text-gray-500"> ({p.enganches} enganches)</span>}
              </Td>
              <Td>{fechaHora(p.desde)}</Td>
              <Td>
                <Dinero v={p.total} />
              </Td>
              <Td>
                {p.gastos > 0 ? <>− <Dinero v={p.gastos} /></> : '—'}
                {p.gastosPendientes > 0 && <span className="block text-xs text-amber-700">{money(p.gastosPendientes)} por aprobar</span>}
              </Td>
              <Td className="font-semibold">
                {p.aEntregar < 0 ? <span className="text-amber-800">Le debes <Dinero v={-p.aEntregar} /></span> : <Dinero v={p.aEntregar} />}
              </Td>
              <Td className="text-right">
                {admin && (
                  <Button
                    tam="sm"
                    onClick={() => {
                      setCorte(p);
                      setModo('REEMBOLSAR');
                      setEntregado(String(p.aEntregar < 0 ? -p.aEntregar : p.aEntregar));
                      setNota('');
                      setError(undefined);
                    }}
                  >
                    {p.aEntregar < 0 ? 'Registrar reembolso' : 'Recibir dinero'}
                  </Button>
                )}
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>

      <Card titulo="Historial de cortes" className="!p-0">
        <Tabla
          cabeceras={['Fecha', 'Persona', 'Registrado', 'Entregado', 'Diferencia', 'Recibió', '']}
          vacio={hist.data?.length === 0 ? 'Aún no hay cortes' : undefined}
        >
          {hist.data?.map((r) => {
            const d = Number(r.diferencia);
            return (
              <tr key={r.id}>
                <Td>{fechaHora(r.fecha)}</Td>
                <Td>
                  {r.cobrador.nombre} <span className="text-xs text-gray-500">({r._count.abonos} cobros)</span>
                </Td>
                <Td>
                  <Dinero v={r.montoRegistrado} />
                </Td>
                <Td>
                  {r.reembolso ? <>Reembolsado <Dinero v={r.montoEntregado} /></> : <Dinero v={r.montoEntregado} />}
                </Td>
                <Td>
                  <Badge tono={d === 0 ? 'verde' : r.reembolso ? (d > 0 ? 'rojo' : 'ambar') : d < 0 ? 'rojo' : 'ambar'}>
                    {d === 0 ? 'cuadra' : r.reembolso ? (d > 0 ? `se le deben ${money(d)}` : `se le pagaron ${money(-d)} de más`) : d < 0 ? `faltan ${money(-d)}` : `sobran ${money(d)}`}
                  </Badge>
                </Td>
                <Td>{r.recibidaPor?.nombre ?? '—'}</Td>
                <Td>
                  <Link href={`/rendiciones/${r.id}`} className="text-brand-700 hover:underline">
                    Detalle
                  </Link>
                </Td>
              </tr>
            );
          })}
        </Tabla>
      </Card>

      <Modal abierto={!!corte} titulo={`Corte de ${corte?.cobrador.nombre}`} onCerrar={() => setCorte(null)}>
        {corte && (
          <div className="space-y-3">
            <p className="text-sm">
              Cobrado en el sistema: <b>{money(corte.total)}</b> ({corte.abonos} cobros).
              {corte.gastos > 0 && <> Gastos aprobados: <b>− {money(corte.gastos)}</b>.</>}
              {!debemos && <> Debe entregar: <b>{money(corte.aEntregar)}</b>.</>}
            </p>
            {corte.gastosPendientes > 0 && <Alerta tono="ambar">Hay {money(corte.gastosPendientes)} en gastos sin aprobar; no se descuentan. Apruébalos en Gastos antes del corte si corresponde.</Alerta>}
            {debemos && (
              <>
                <Alerta tono="azul">
                  Los gastos aprobados ({money(corte.gastos)}) superan lo cobrado ({money(corte.total)}): <b>la empresa le debe {money(-corte.aEntregar)} a {corte.cobrador.nombre}</b>. ¿Cómo lo cierras?
                </Alerta>
                <div className="space-y-2 text-sm">
                  <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${modo === 'REEMBOLSAR' ? 'border-brand-500 bg-brand-50' : 'border-gray-200'}`}>
                    <input type="radio" name="modo" checked={modo === 'REEMBOLSAR'} onChange={() => elegirModo('REEMBOLSAR')} />
                    <span><b>Reembolsar ahora</b><br /><span className="text-gray-600">Le pagas {money(-corte.aEntregar)}: lo cobrado se queda en la empresa y le completas el resto de sus gastos.</span></span>
                  </label>
                  <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${modo === 'DIFERIR' ? 'border-brand-500 bg-brand-50' : 'border-gray-200'}`}>
                    <input type="radio" name="modo" checked={modo === 'DIFERIR'} onChange={() => elegirModo('DIFERIR')} />
                    <span><b>Dejar los gastos para el siguiente corte</b><br /><span className="text-gray-600">Entrega lo cobrado ({money(corte.aEntregarDiferido)}); los gastos que no caben siguen pendientes y se compensan después.</span></span>
                  </label>
                </div>
              </>
            )}
            <Field label={reembolsa ? 'Dinero que le pagas a la persona' : 'Dinero que te entrega'}>
              <Input type="number" step="0.01" min="0" autoFocus value={entregado} onChange={(e) => setEntregado(e.target.value)} />
            </Field>
            {dif !== 0 && (
              <Alerta tono={dif < 0 ? 'rojo' : 'ambar'}>
                {reembolsa
                  ? dif < 0 ? `Le pagas ${money(-dif)} de menos: quedaría a deber.` : `Le pagas ${money(dif)} de más.`
                  : dif < 0 ? `Faltan ${money(-dif)}` : `Sobran ${money(dif)}`}{' '}
                respecto a lo esperado ({money(esperado)}).
              </Alerta>
            )}
            <Field label="Nota">
              <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" />
            </Field>
            <ErrorMsg e={error} />
            <Button className="w-full" disabled={enviando || entregado === ''} onClick={hacerCorte}>
              {reembolsa ? 'Confirmar reembolso' : 'Confirmar corte'}
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}

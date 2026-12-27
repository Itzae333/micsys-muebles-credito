'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { esAdmin } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fechaDia, fechaHora, money } from '@/lib/format';
import { descartarPendiente, sincronizar, usePendientes } from '@/lib/offline';
import type { ResultadoAbono } from '@/lib/offline';
import { UbicacionCliente } from '@/components/ubicacion-cliente';
import { FormCobro } from '@/components/form-cobro';
import { Alerta, Badge, Button, Card, Cargando, ErrorMsg, Input, Modal, Select, Stat, Titulo, tonoCobro } from '@/components/ui';

interface Cuenta {
  ventaId: string;
  folio: number;
  cliente: { id: string; nombre: string; telefono: string | null; domicilio: string; referenciaDomicilio: string | null; lat: number | null; lng: number | null };
  ruta: { id: string; nombre: string } | null;
  cobrador: { id: string; nombre: string } | null;
  saldo: number;
  montoPago: number;
  periodicidad: string;
  estado: 'VENCIDA' | 'HOY' | 'AL_CORRIENTE';
  vencido: number;
  deHoy: number;
  sugerido: number;
  diasAtraso: number;
  cuotasVencidas: number;
  proximoVencimiento: string | null;
  ultimoAbono: { fecha: string; monto: number } | null;
}
interface Ruta {
  cuentas: Cuenta[];
  resumen: { cuentas: number; vencidas: number; hoy: number; montoVencido: number; montoHoy: number };
}

const ESTADO_TXT = { VENCIDA: 'Vencida', HOY: 'Cobra hoy', AL_CORRIENTE: 'Al corriente' };

export default function Cobranza() {
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const admin = usuario ? esAdmin(usuario.rol) : false;
  const [rutaId, setRutaId] = useState('');
  const [cobradorId, setCobradorId] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'TODAS' | 'VENCIDA' | 'HOY'>('TODAS');
  const [cobrando, setCobrando] = useState<Cuenta | null>(null);
  const [mapaDe, setMapaDe] = useState<Cuenta | null>(null);
  const [ok, setOk] = useState<{ cuenta: Cuenta; r: ResultadoAbono; monto: number } | null>(null);
  const pendientes = usePendientes();

  const rutas = useQuery({ queryKey: ['rutas'], queryFn: () => api<Array<{ id: string; nombre: string }>>('/rutas') });
  const users = useQuery({ queryKey: ['usuarios-basico'], queryFn: () => api<Array<{ id: string; nombre: string; rol: string }>>('/usuarios/basico'), enabled: admin });
  const dia = useQuery({ queryKey: ['mi-dia'], queryFn: () => api<{ cobradoHoy: number; abonosHoy: number; pendienteRendir: number }>('/cobranza/mi-dia') });
  const ruta = useQuery({
    queryKey: ['cobranza-ruta', rutaId, cobradorId],
    queryFn: () => api<Ruta>(`/cobranza/ruta${qs({ rutaId, cobradorId })}`),
  });

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (ruta.data?.cuentas ?? []).filter(
      (c) => (filtro === 'TODAS' || c.estado === filtro) && (!t || c.cliente.nombre.toLowerCase().includes(t) || c.cliente.domicilio.toLowerCase().includes(t) || String(c.folio) === t),
    );
  }, [ruta.data, busca, filtro]);

  const refrescar = () => {
    void qc.invalidateQueries({ queryKey: ['cobranza-ruta'] });
    void qc.invalidateQueries({ queryKey: ['mi-dia'] });
  };

  return (
    <>
      <Titulo>Cobranza</Titulo>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat etiqueta="Cobrado hoy" valor={money(dia.data?.cobradoHoy)} nota={`${dia.data?.abonosHoy ?? 0} cobros`} tono="ok" />
        <Stat etiqueta="Por entregar (corte)" valor={money(dia.data?.pendienteRendir)} nota={<Link href="/rendiciones" className="underline">Ver cortes</Link>} />
        <Stat etiqueta="Vencido en mi ruta" valor={money(ruta.data?.resumen.montoVencido)} tono={ruta.data?.resumen.montoVencido ? 'alerta' : 'neutro'} nota={`${ruta.data?.resumen.vencidas ?? 0} cuentas`} />
        <Stat etiqueta="Toca cobrar hoy" valor={money(ruta.data?.resumen.montoHoy)} nota={`${ruta.data?.resumen.hoy ?? 0} cuentas`} />
      </div>

      {pendientes.length > 0 && (
        <Card titulo={`Cobros sin sincronizar (${pendientes.length})`} className="mb-4 border-amber-300" acciones={<Button tam="sm" onClick={async () => { await sincronizar(); refrescar(); }}>Sincronizar ahora</Button>}>
          <p className="mb-2 text-sm text-gray-600">Se guardaron en este teléfono porque no había internet. Se enviarán solos al volver la conexión.</p>
          <ul className="divide-y divide-gray-100 text-sm">
            {pendientes.map((p) => (
              <li key={p.idCliente} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <b>{p.etiqueta.cliente}</b> · folio venta {p.etiqueta.folio} · {money(p.payload.monto)} · {fechaHora(p.payload.fecha)}
                  {p.error && <span className="block text-red-700">⚠ {p.error}</span>}
                </span>
                {p.error && (
                  <Button variante="peligro" tam="sm" onClick={() => descartarPendiente(p.idCliente)}>
                    Descartar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <Input placeholder="Buscar cliente, domicilio o folio…" value={busca} onChange={(e) => setBusca(e.target.value)} className="sm:col-span-2" />
        <Select value={rutaId} onChange={(e) => setRutaId(e.target.value)}>
          <option value="">Todas las rutas</option>
          {rutas.data?.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
        </Select>
        {admin && (
          <Select value={cobradorId} onChange={(e) => setCobradorId(e.target.value)}>
            <option value="">Todos los cobradores</option>
            {users.data?.filter((u) => u.rol !== 'VENDEDOR').map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </Select>
        )}
      </div>
      <div className="mb-4 flex gap-2">
        {(['TODAS', 'VENCIDA', 'HOY'] as const).map((f) => (
          <Button key={f} variante={filtro === f ? 'primario' : 'secundario'} tam="sm" onClick={() => setFiltro(f)}>
            {f === 'TODAS' ? 'Todas' : f === 'VENCIDA' ? 'Vencidas' : 'Hoy'}
          </Button>
        ))}
      </div>

      <ErrorMsg e={ruta.error} />
      {ruta.isLoading && <Cargando />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((c) => {
          const sinPin = c.cliente.lat == null || c.cliente.lng == null;
          return (
            <article key={c.ventaId} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/ventas/${c.ventaId}`} className="block truncate font-semibold hover:underline">{c.cliente.nombre}</Link>
                  <p className="text-sm text-gray-600">{c.cliente.domicilio}</p>
                  {c.cliente.referenciaDomicilio && <p className="text-xs text-gray-500">Ref: {c.cliente.referenciaDomicilio}</p>}
                </div>
                <Badge tono={tonoCobro(c.estado)}>{ESTADO_TXT[c.estado]}{c.diasAtraso > 0 ? ` · ${c.diasAtraso}d` : ''}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-xs text-gray-500">Pedir hoy</dt><dd className="font-semibold">{money(c.sugerido || c.montoPago)}</dd></div>
                <div><dt className="text-xs text-gray-500">Saldo</dt><dd>{money(c.saldo)}</dd></div>
                <div><dt className="text-xs text-gray-500">Último abono</dt><dd>{c.ultimoAbono ? fechaDia(c.ultimoAbono.fecha) : 'Ninguno'}</dd></div>
              </dl>
              <p className="mt-1 text-xs text-gray-500">Venta #{c.folio}{c.ruta ? ` · ${c.ruta.nombre}` : ''}{admin && c.cobrador ? ` · ${c.cobrador.nombre}` : ''}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => setCobrando(c)} className="flex-1">Cobrar</Button>
                <Button variante="secundario" onClick={() => setMapaDe(c)} title={sinPin ? 'Sin ubicación exacta' : 'Ver mapa y cómo llegar'}>
                  📍 Mapa{sinPin && <span className="text-amber-600" aria-label="sin ubicación exacta">⚠</span>}
                </Button>
                {c.cliente.telefono && <a className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50" href={`tel:${c.cliente.telefono}`}>📞</a>}
              </div>
            </article>
          );
        })}
      </div>
      {!ruta.isLoading && lista.length === 0 && <p className="py-10 text-center text-sm text-gray-500">No hay cuentas con ese filtro.</p>}

      <Modal abierto={!!mapaDe} titulo={mapaDe ? `Ubicación de ${mapaDe.cliente.nombre}` : ''} onCerrar={() => setMapaDe(null)}>
        {mapaDe && (
          <div className="space-y-2">
            <p className="text-sm text-gray-600">{mapaDe.cliente.domicilio}{mapaDe.cliente.referenciaDomicilio ? ` · Ref: ${mapaDe.cliente.referenciaDomicilio}` : ''}</p>
            <UbicacionCliente key={`${mapaDe.cliente.lat}-${mapaDe.cliente.lng}`} cliente={mapaDe.cliente} />
          </div>
        )}
      </Modal>

      <Modal abierto={!!cobrando} titulo={cobrando ? `Cobrar a ${cobrando.cliente.nombre}` : ''} onCerrar={() => setCobrando(null)}>
        {cobrando && (
          <FormCobro
            cuenta={{ ventaId: cobrando.ventaId, folio: cobrando.folio, clienteNombre: cobrando.cliente.nombre, saldo: cobrando.saldo, montoPago: cobrando.montoPago, sugerido: cobrando.sugerido, vencido: cobrando.vencido }}
            onListo={(r, monto) => {
              setOk({ cuenta: cobrando, r, monto });
              setCobrando(null);
              refrescar();
            }}
          />
        )}
      </Modal>

      <Modal abierto={!!ok} titulo={ok?.r.enCola ? 'Guardado sin conexión' : 'Cobro registrado'} onCerrar={() => setOk(null)}>
        {ok && (
          <div className="space-y-3">
            <Alerta tono={ok.r.enCola ? 'ambar' : 'verde'}>
              {ok.r.enCola
                ? `Se guardó el cobro de ${money(ok.monto)} en este teléfono. Se enviará automáticamente cuando haya internet.`
                : `Cobro de ${money(ok.monto)} a ${ok.cuenta.cliente.nombre}. Recibo #${ok.r.folioRecibo}.`}
            </Alerta>
            <div className="flex gap-2">
              {ok.r.abonoId && <Link href={`/recibo/${ok.r.abonoId}`} target="_blank" className="flex-1 rounded-lg bg-brand-600 px-4 py-2 text-center text-sm font-medium text-white">Ver / imprimir recibo</Link>}
              <Button variante="secundario" className="flex-1" onClick={() => setOk(null)}>Listo</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

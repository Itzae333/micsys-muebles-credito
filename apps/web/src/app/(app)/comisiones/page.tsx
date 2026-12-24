'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { esAdmin } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fecha, money } from '@/lib/format';
import { ComisionInput, aBody, leerComision } from '@/components/comision-input';
import type { ValorComision } from '@/components/comision-input';
import { Badge, Button, Card, Cargando, Dinero, ErrorMsg, Select, Stat, Tabla, Td, Titulo } from '@/components/ui';

interface Com {
  id: string;
  tipo: 'VENTA' | 'COBRO';
  base: string;
  porcentaje: string;
  esFijo: boolean;
  monto: string;
  estado: 'PENDIENTE' | 'PAGADA' | 'CANCELADA';
  creadoEn: string;
  usuario: { id: string; nombre: string };
  venta: { folio: number; cliente: { nombre: string } };
  abono: { folioRecibo: number } | null;
}
interface Resp {
  items: Com[];
  resumen: Array<{ usuarioId: string; nombre: string; pendiente: number; pagada: number }>;
}

export default function Comisiones() {
  const { usuario } = useAuth();
  const admin = usuario ? esAdmin(usuario.rol) : false;
  const qc = useQueryClient();
  const [estado, setEstado] = useState('PENDIENTE');
  const [usuarioId, setUsuarioId] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [error, setError] = useState<unknown>();
  const q = useQuery({
    queryKey: ['comisiones', estado, usuarioId],
    queryFn: () => api<Resp>(`/comisiones${qs({ estado, usuarioId })}`),
  });
  const users = useQuery({
    queryKey: ['usuarios-basico'],
    queryFn: () => api<Array<{ id: string; nombre: string }>>('/usuarios/basico'),
    enabled: admin,
  });

  const pendientes = q.data?.items.filter((c) => c.estado === 'PENDIENTE') ?? [];
  const totalSel = pendientes.filter((c) => sel.has(c.id)).reduce((s, c) => s + Number(c.monto), 0);

  async function pagar() {
    setError(undefined);
    try {
      await api('/comisiones/pagar', { body: { ids: [...sel] } });
      setSel(new Set());
      void qc.invalidateQueries({ queryKey: ['comisiones'] });
    } catch (e) {
      setError(e);
    }
  }
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <>
      {usuario?.rol === 'DUENO' && <ConfigComisiones />}
      <Titulo acciones={admin && sel.size > 0 && <Button onClick={pagar}>Marcar {sel.size} como pagadas ({money(totalSel)})</Button>}>
        Comisiones
      </Titulo>
      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <Select
          value={estado}
          onChange={(e) => {
            setEstado(e.target.value);
            setSel(new Set());
          }}
        >
          <option value="PENDIENTE">Pendientes de pago</option>
          <option value="PAGADA">Pagadas</option>
          <option value="CANCELADA">Canceladas</option>
          <option value="">Todas</option>
        </Select>
        {admin && (
          <Select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
            <option value="">Todas las personas</option>
            {users.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {q.data?.resumen.map((r) => (
          <Stat key={r.usuarioId} etiqueta={r.nombre} valor={money(r.pendiente)} nota={`Pagado: ${money(r.pagada)}`} />
        ))}
      </div>
      <ErrorMsg e={q.error ?? error} />
      {q.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla
          cabeceras={['', 'Fecha', 'Persona', 'Concepto', 'Cliente', 'Base', 'Regla', 'Comisión', 'Estado']}
          vacio={q.data?.items.length === 0 ? 'Sin comisiones' : undefined}
        >
          {q.data?.items.map((c) => (
            <tr key={c.id}>
              <Td>
                {admin && c.estado === 'PENDIENTE' && (
                  <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} aria-label="Seleccionar" />
                )}
              </Td>
              <Td>{fecha(c.creadoEn)}</Td>
              <Td>{c.usuario.nombre}</Td>
              <Td>{c.tipo === 'VENTA' ? `Venta #${c.venta.folio}` : `Cobro #${c.abono?.folioRecibo} (venta #${c.venta.folio})`}</Td>
              <Td>{c.venta.cliente.nombre}</Td>
              <Td>
                <Dinero v={c.base} />
              </Td>
              <Td>{c.esFijo ? 'fijo' : `${Number(c.porcentaje)}%`}</Td>
              <Td className="font-semibold">
                <Dinero v={c.monto} />
              </Td>
              <Td>
                <Badge tono={c.estado === 'PAGADA' ? 'verde' : c.estado === 'CANCELADA' ? 'gris' : 'ambar'}>{c.estado.toLowerCase()}</Badge>
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>
    </>
  );
}

/** Regla por defecto del negocio (cada persona puede tener la suya en Usuarios). */
function ConfigComisiones() {
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ['membresia'], queryFn: () => api<{ comisionVentaPct: string; comisionCobroPct: string; comisionVentaFija: string | null; comisionCobroFija: string | null }>('/membresia') });
  const [abierto, setAbierto] = useState(false);
  const [cv, setCv] = useState<ValorComision>({ modo: 'PCT', valor: '3' });
  const [cc, setCc] = useState<ValorComision>({ modo: 'PCT', valor: '5' });
  const [error, setError] = useState<unknown>();
  const [ok, setOk] = useState(false);
  if (!m.data) return null;
  const d = m.data;
  const resumen = (pct: string, fija: string | null) => (fija != null ? `${money(fija)} fijo` : `${Number(pct)}%`);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    const v = aBody(cv);
    const c = aBody(cc);
    try {
      await api('/membresia/comisiones', { method: 'PATCH', body: { comisionVentaPct: v.pct ?? Number(d.comisionVentaPct), comisionVentaFija: v.fija, comisionCobroPct: c.pct ?? Number(d.comisionCobroPct), comisionCobroFija: c.fija } });
      void qc.invalidateQueries({ queryKey: ['membresia'] });
      setOk(true);
      setAbierto(false);
    } catch (err) {
      setError(err);
    }
  }
  return (
    <Card className="mb-4" titulo="Regla de comisión del negocio" acciones={<Button tam="sm" variante="secundario" onClick={() => { setCv(leerComision(d.comisionVentaPct, d.comisionVentaFija)); setCc(leerComision(d.comisionCobroPct, d.comisionCobroFija)); setAbierto(!abierto); }}>{abierto ? 'Cerrar' : 'Cambiar'}</Button>}>
      <p className="text-sm text-gray-700">Por venta: <b>{resumen(d.comisionVentaPct, d.comisionVentaFija)}</b> · Por cada cobro: <b>{resumen(d.comisionCobroPct, d.comisionCobroFija)}</b>. {ok && <span className="text-green-700">Guardado.</span>}</p>
      <p className="text-xs text-gray-500">Aplica a vendedores y cobradores que no tengan una regla propia (Usuarios). Dueño y administradores no generan comisión salvo que se les asigne una.</p>
      {abierto && (
        <form onSubmit={guardar} className="mt-3 grid gap-3 sm:grid-cols-2">
          <ComisionInput label="Por venta" valor={cv} onChange={setCv} vacioTexto="Elige…" />
          <ComisionInput label="Por cada cobro" valor={cc} onChange={setCc} vacioTexto="Elige…" />
          <div className="sm:col-span-2"><ErrorMsg e={error} /><Button type="submit" disabled={!cv.modo || !cc.modo}>Guardar regla</Button></div>
        </form>
      )}
    </Card>
  );
}

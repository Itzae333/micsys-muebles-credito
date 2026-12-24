'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fechaDia, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, ErrorMsg, Field, Input, Modal, Select, Tabla, Td, Titulo } from '@/components/ui';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

interface Negocio {
  id: string;
  nombre: string;
  estado: string;
  vigenteHasta: string | null;
  plan: { id: string; nombre: string; precioMensual: string };
  usuarios: Array<{ nombre: string; email: string; telefono: string | null }>;
  uso: { usuarios: number; clientes: number; ventasMes: number };
}
interface Plan {
  id: string;
  nombre: string;
  precioMensual: string;
  maxUsuarios: number | null;
  maxClientes: number | null;
  maxVentasMes: number | null;
  activo: boolean;
}
interface UsuarioNeg {
  id: string;
  nombre: string;
  email: string;
  rol: string;
  activo: boolean;
}

const limite = (n: number | null) => (n == null ? 'sin límite' : String(n));
const vacioNegocio = { negocio: '', nombre: '', email: '', telefono: '', password: '', planId: '', modo: 'prueba', dias: '14', meses: '1' };
const vacioPlan = { nombre: '', precioMensual: '', maxUsuarios: '', maxClientes: '', maxVentasMes: '' };

/**
 * Panel de la plataforma (quien vende las membresías): empresas con su plan y vigencia, sus usuarios,
 * pagos y catálogo de planes. Requiere ADMIN_KEY.
 */
export default function Plataforma() {
  const [key, setKey] = useState(() => (typeof window === 'undefined' ? '' : (sessionStorage.getItem('admin_key') ?? '')));
  const [entrada, setEntrada] = useState('');
  const qc = useQueryClient();

  async function llamar<T>(path: string, init?: RequestInit): Promise<T> {
    const r = await fetch(`${BASE}/admin${path}`, { ...init, headers: { 'x-admin-key': key, 'content-type': 'application/json' } });
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error(Array.isArray(d?.message) ? d.message.join(', ') : (d?.message ?? 'Error'));
    return d as T;
  }
  const negocios = useQuery({ queryKey: ['adm-neg', key], queryFn: () => llamar<Negocio[]>('/negocios'), enabled: !!key, retry: false });
  const planes = useQuery({ queryKey: ['adm-planes', key], queryFn: () => llamar<Plan[]>('/planes'), enabled: !!key, retry: false });
  const [tab, setTab] = useState<'negocios' | 'planes'>('negocios');
  const [pago, setPago] = useState<Negocio | null>(null);
  const [f, setF] = useState({ monto: '', meses: '1', referencia: '' });
  const [nuevo, setNuevo] = useState(false);
  const [fn, setFn] = useState(vacioNegocio);
  const [verUsuarios, setVerUsuarios] = useState<Negocio | null>(null);
  const usuariosNeg = useQuery({ queryKey: ['adm-usr', verUsuarios?.id], queryFn: () => llamar<UsuarioNeg[]>(`/negocios/${verUsuarios!.id}/usuarios`), enabled: !!verUsuarios });
  const [editPlan, setEditPlan] = useState<Plan | 'nuevo' | null>(null);
  const [fp, setFp] = useState(vacioPlan);
  const [error, setError] = useState<unknown>();

  if (!key || negocios.error) {
    return (
      <main className="mx-auto max-w-sm p-6">
        <Titulo>Plataforma</Titulo>
        <Card>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              sessionStorage.setItem('admin_key', entrada);
              setKey(entrada);
              void qc.invalidateQueries();
            }}
            className="space-y-3"
          >
            <Field label="Llave de administración (ADMIN_KEY)">
              <Input type="password" value={entrada} onChange={(e) => setEntrada(e.target.value)} />
            </Field>
            <ErrorMsg e={negocios.error} />
            <Button type="submit" className="w-full">Entrar</Button>
          </form>
        </Card>
      </main>
    );
  }

  const refrescar = () => void qc.invalidateQueries({ queryKey: ['adm-neg', key] });
  const refrescarPlanes = () => void qc.invalidateQueries({ queryKey: ['adm-planes', key] });

  async function registrarPago(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      await llamar(`/negocios/${pago!.id}/pago`, { method: 'POST', body: JSON.stringify({ monto: Number(f.monto), meses: Number(f.meses), referencia: f.referencia || undefined }) });
      setPago(null);
      refrescar();
    } catch (err) {
      setError(err);
    }
  }
  async function cambiar(n: Negocio, data: object) {
    try {
      await llamar(`/negocios/${n.id}`, { method: 'PATCH', body: JSON.stringify(data) });
      refrescar();
    } catch (err) {
      alert((err as Error).message);
    }
  }
  async function crearNegocio(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      await llamar('/negocios', {
        method: 'POST',
        body: JSON.stringify({
          negocio: fn.negocio,
          nombre: fn.nombre,
          email: fn.email,
          telefono: fn.telefono || undefined,
          password: fn.password,
          planId: fn.planId,
          ...(fn.modo === 'activo' ? { meses: Number(fn.meses) } : { diasPrueba: Number(fn.dias) }),
        }),
      });
      setNuevo(false);
      refrescar();
    } catch (err) {
      setError(err);
    }
  }
  async function usuarioAccion(u: UsuarioNeg, data: object) {
    try {
      await llamar(`/usuarios/${u.id}`, { method: 'PATCH', body: JSON.stringify(data) });
      void qc.invalidateQueries({ queryKey: ['adm-usr'] });
    } catch (err) {
      alert((err as Error).message);
    }
  }
  async function guardarPlan(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    const num = (v: string) => (v.trim() === '' ? null : Number(v));
    const body = { nombre: fp.nombre, precioMensual: Number(fp.precioMensual), maxUsuarios: num(fp.maxUsuarios), maxClientes: num(fp.maxClientes), maxVentasMes: num(fp.maxVentasMes), activo: true };
    try {
      await llamar(editPlan === 'nuevo' ? '/planes' : `/planes/${(editPlan as Plan).id}`, { method: editPlan === 'nuevo' ? 'POST' : 'PATCH', body: JSON.stringify(body) });
      setEditPlan(null);
      refrescarPlanes();
    } catch (err) {
      setError(err);
    }
  }
  async function alternarPlan(p: Plan) {
    try {
      await llamar(`/planes/${p.id}`, { method: 'PATCH', body: JSON.stringify({ activo: !p.activo }) });
      refrescarPlanes();
    } catch (err) {
      alert((err as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      <Titulo
        acciones={
          <>
            {tab === 'negocios' && <Button onClick={() => { setFn({ ...vacioNegocio, planId: planes.data?.find((p) => p.activo)?.id ?? '' }); setError(undefined); setNuevo(true); }}>+ Nueva empresa</Button>}
            {tab === 'planes' && <Button onClick={() => { setFp(vacioPlan); setError(undefined); setEditPlan('nuevo'); }}>+ Nuevo plan</Button>}
            <Button variante="secundario" onClick={() => { sessionStorage.removeItem('admin_key'); setKey(''); }}>Salir</Button>
          </>
        }
      >
        Plataforma
      </Titulo>

      <div className="mb-4 flex gap-1 border-b">
        {(['negocios', 'planes'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {t === 'negocios' ? `Empresas (${negocios.data?.length ?? 0})` : 'Planes'}
          </button>
        ))}
      </div>

      {tab === 'negocios' && (
        <Card className="!p-0">
          <Tabla cabeceras={['Empresa', 'Dueño', 'Plan', 'Estado', 'Vigente hasta', 'Uso (usr/cli/ventas mes)', '']} vacio={negocios.data?.length === 0 ? 'Aún no hay empresas' : undefined}>
            {negocios.data?.map((n) => (
              <tr key={n.id}>
                <Td>{n.nombre}</Td>
                <Td>
                  {n.usuarios[0]?.nombre}
                  <span className="block text-xs text-gray-500">{n.usuarios[0]?.email}</span>
                </Td>
                <Td>
                  <Select value={n.plan.id} onChange={(e) => cambiar(n, { planId: e.target.value })} className="!w-auto">
                    {planes.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {money(p.precioMensual)}</option>)}
                  </Select>
                </Td>
                <Td><Badge tono={n.estado === 'ACTIVO' ? 'verde' : n.estado === 'PRUEBA' ? 'azul' : 'rojo'}>{n.estado.toLowerCase()}</Badge></Td>
                <Td>{fechaDia(n.vigenteHasta)}</Td>
                <Td>{n.uso.usuarios} / {n.uso.clientes} / {n.uso.ventasMes}</Td>
                <Td className="space-x-2 whitespace-nowrap text-right">
                  <Button tam="sm" onClick={() => { setPago(n); setF({ monto: String(Number(n.plan.precioMensual)), meses: '1', referencia: '' }); setError(undefined); }}>Registrar pago</Button>
                  <Button tam="sm" variante="secundario" onClick={() => setVerUsuarios(n)}>Usuarios</Button>
                  {n.estado !== 'SUSPENDIDO' ? (
                    <Button tam="sm" variante="secundario" onClick={() => cambiar(n, { estado: 'SUSPENDIDO' })}>Suspender</Button>
                  ) : (
                    <Button tam="sm" variante="secundario" onClick={() => cambiar(n, { estado: 'ACTIVO' })}>Reactivar</Button>
                  )}
                </Td>
              </tr>
            ))}
          </Tabla>
        </Card>
      )}

      {tab === 'planes' && (
        <Card className="!p-0">
          <Tabla cabeceras={['Plan', 'Precio mensual', 'Usuarios', 'Clientes', 'Ventas / mes', 'Estado', '']}>
            {planes.data?.map((p) => (
              <tr key={p.id} className={p.activo ? '' : 'text-gray-400'}>
                <Td className="font-medium">{p.nombre}</Td>
                <Td>{money(p.precioMensual)}</Td>
                <Td>{limite(p.maxUsuarios)}</Td>
                <Td>{limite(p.maxClientes)}</Td>
                <Td>{limite(p.maxVentasMes)}</Td>
                <Td><Badge tono={p.activo ? 'verde' : 'gris'}>{p.activo ? 'disponible' : 'oculto'}</Badge></Td>
                <Td className="space-x-2 whitespace-nowrap text-right">
                  <button className="text-brand-700 hover:underline" onClick={() => { setFp({ nombre: p.nombre, precioMensual: String(Number(p.precioMensual)), maxUsuarios: p.maxUsuarios?.toString() ?? '', maxClientes: p.maxClientes?.toString() ?? '', maxVentasMes: p.maxVentasMes?.toString() ?? '' }); setError(undefined); setEditPlan(p); }}>Editar</button>
                  <button className="text-gray-600 hover:underline" onClick={() => alternarPlan(p)}>{p.activo ? 'Ocultar' : 'Mostrar'}</button>
                </Td>
              </tr>
            ))}
          </Tabla>
        </Card>
      )}

      <Modal abierto={!!pago} titulo={`Pago de ${pago?.nombre}`} onCerrar={() => setPago(null)}>
        <form onSubmit={registrarPago} className="space-y-3">
          <Field label="Monto recibido"><Input type="number" step="0.01" min="0" required value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} /></Field>
          <Field label="Meses que cubre" hint="Extiende la vigencia desde hoy o desde el vencimiento actual"><Input type="number" min="1" max="36" required value={f.meses} onChange={(e) => setF({ ...f, meses: e.target.value })} /></Field>
          <Field label="Referencia"><Input value={f.referencia} onChange={(e) => setF({ ...f, referencia: e.target.value })} placeholder="Transferencia, folio…" /></Field>
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Registrar y extender vigencia</Button>
        </form>
      </Modal>

      <Modal abierto={nuevo} titulo="Nueva empresa" onCerrar={() => setNuevo(false)}>
        <form onSubmit={crearNegocio} className="space-y-3">
          <Field label="Nombre de la empresa"><Input required value={fn.negocio} onChange={(e) => setFn({ ...fn, negocio: e.target.value })} placeholder="Mueblería López" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre del dueño"><Input required value={fn.nombre} onChange={(e) => setFn({ ...fn, nombre: e.target.value })} /></Field>
            <Field label="Teléfono"><Input value={fn.telefono} onChange={(e) => setFn({ ...fn, telefono: e.target.value })} /></Field>
            <Field label="Correo (para entrar)"><Input type="email" required value={fn.email} onChange={(e) => setFn({ ...fn, email: e.target.value })} /></Field>
            <Field label="Contraseña inicial" hint="Mínimo 8 caracteres"><Input type="text" minLength={8} required value={fn.password} onChange={(e) => setFn({ ...fn, password: e.target.value })} /></Field>
          </div>
          <Field label="Plan">
            <Select required value={fn.planId} onChange={(e) => setFn({ ...fn, planId: e.target.value })}>
              <option value="">Elige un plan…</option>
              {planes.data?.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre} · {money(p.precioMensual)}</option>)}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Inicio">
              <Select value={fn.modo} onChange={(e) => setFn({ ...fn, modo: e.target.value })}>
                <option value="prueba">Periodo de prueba</option>
                <option value="activo">Ya pagó (activo)</option>
              </Select>
            </Field>
            {fn.modo === 'prueba' ? (
              <Field label="Días de prueba"><Input type="number" min="0" max="365" value={fn.dias} onChange={(e) => setFn({ ...fn, dias: e.target.value })} /></Field>
            ) : (
              <Field label="Meses pagados" hint="Registra el pago después con “Registrar pago”"><Input type="number" min="1" max="36" value={fn.meses} onChange={(e) => setFn({ ...fn, meses: e.target.value })} /></Field>
            )}
          </div>
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Crear empresa y dueño</Button>
        </form>
      </Modal>

      <Modal abierto={!!verUsuarios} titulo={`Usuarios de ${verUsuarios?.nombre}`} onCerrar={() => setVerUsuarios(null)} ancho="max-w-2xl">
        <div className="space-y-3">
          <Alerta tono="azul">Cada empresa administra a sus propios usuarios desde su cuenta. Aquí solo puedes desactivarlos o restablecer una contraseña.</Alerta>
          <Tabla cabeceras={['Nombre', 'Correo', 'Rol', 'Estado', '']}>
            {usuariosNeg.data?.map((u) => (
              <tr key={u.id} className={u.activo ? '' : 'text-gray-400'}>
                <Td>{u.nombre}</Td>
                <Td>{u.email}</Td>
                <Td>{u.rol.toLowerCase().replace('_', ' / ')}</Td>
                <Td><Badge tono={u.activo ? 'verde' : 'gris'}>{u.activo ? 'activo' : 'inactivo'}</Badge></Td>
                <Td className="space-x-2 whitespace-nowrap text-right">
                  <button className="text-gray-700 hover:underline" onClick={() => usuarioAccion(u, { activo: !u.activo })}>{u.activo ? 'Desactivar' : 'Activar'}</button>
                  <button
                    className="text-brand-700 hover:underline"
                    onClick={() => {
                      const p = prompt(`Nueva contraseña para ${u.email} (mínimo 8 caracteres):`);
                      if (p) void usuarioAccion(u, { password: p });
                    }}
                  >
                    Nueva contraseña
                  </button>
                </Td>
              </tr>
            ))}
          </Tabla>
        </div>
      </Modal>

      <Modal abierto={!!editPlan} titulo={editPlan === 'nuevo' ? 'Nuevo plan' : 'Editar plan'} onCerrar={() => setEditPlan(null)}>
        <form onSubmit={guardarPlan} className="space-y-3">
          <Field label="Nombre"><Input required value={fp.nombre} onChange={(e) => setFp({ ...fp, nombre: e.target.value })} /></Field>
          <Field label="Precio mensual"><Input type="number" step="0.01" min="0" required value={fp.precioMensual} onChange={(e) => setFp({ ...fp, precioMensual: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Máx. usuarios" hint="Vacío = sin límite"><Input type="number" min="1" value={fp.maxUsuarios} onChange={(e) => setFp({ ...fp, maxUsuarios: e.target.value })} /></Field>
            <Field label="Máx. clientes"><Input type="number" min="1" value={fp.maxClientes} onChange={(e) => setFp({ ...fp, maxClientes: e.target.value })} /></Field>
            <Field label="Máx. ventas/mes"><Input type="number" min="1" value={fp.maxVentasMes} onChange={(e) => setFp({ ...fp, maxVentasMes: e.target.value })} /></Field>
          </div>
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Guardar plan</Button>
        </form>
      </Modal>
    </main>
  );
}

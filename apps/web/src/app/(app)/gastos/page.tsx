'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { esAdmin } from '@muebles/shared';
import { api, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fechaHora, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, Cargando, Dinero, ErrorMsg, Field, Input, Modal, Select, Stat, Tabla, Td, Textarea, Titulo } from '@/components/ui';

interface Gasto {
  id: string;
  categoria: string;
  monto: string;
  fecha: string;
  nota: string | null;
  estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  motivoRechazo: string | null;
  rendicionId: string | null;
  usuario: { id: string; nombre: string };
  revisadoPor: { nombre: string } | null;
}
interface Resp {
  items: Gasto[];
  resumen: Array<{ usuarioId: string; nombre: string; aprobado: number; pendiente: number }>;
}

const CATEGORIAS: Record<string, string> = { GASOLINA: 'Gasolina', CASETA: 'Casetas', VIATICOS: 'Viáticos', MANTENIMIENTO: 'Mantenimiento', OTRO: 'Otro' };
const tono = (e: string) => (e === 'APROBADO' ? 'verde' : e === 'RECHAZADO' ? 'rojo' : 'ambar');

/** Gastos de operación (gasolina, casetas…). Aprobados, se descuentan del dinero que la persona entrega en su corte. */
export default function Gastos() {
  const { usuario } = useAuth();
  const admin = usuario ? esAdmin(usuario.rol) : false;
  const qc = useQueryClient();
  const [estado, setEstado] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const [f, setF] = useState({ categoria: 'GASOLINA', monto: '', nota: '' });
  const [rechazar, setRechazar] = useState<Gasto | null>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<unknown>();
  const q = useQuery({ queryKey: ['gastos', estado], queryFn: () => api<Resp>(`/gastos${qs({ estado })}`) });
  const refrescar = () => {
    void qc.invalidateQueries({ queryKey: ['gastos'] });
    void qc.invalidateQueries({ queryKey: ['rend-pend'] });
  };

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      await api('/gastos', { body: { categoria: f.categoria, monto: Number(f.monto), nota: f.nota.trim() || undefined } });
      setNuevo(false);
      setF({ categoria: 'GASOLINA', monto: '', nota: '' });
      refrescar();
    } catch (err) {
      setError(err);
    }
  }
  async function accion(path: string, body: unknown, cerrar?: () => void) {
    setError(undefined);
    try {
      await api(path, { body });
      cerrar?.();
      refrescar();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <Titulo acciones={<Button onClick={() => { setNuevo(true); setError(undefined); }}>+ Registrar gasto</Button>}>Gastos</Titulo>
      <Alerta tono="azul">Los gastos aprobados (gasolina, casetas…) se restan del dinero que cada persona debe entregar en su corte de caja.</Alerta>
      <div className="my-3 grid gap-2 sm:grid-cols-4">
        <Select value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos</option>
          <option value="PENDIENTE">Por aprobar</option>
          <option value="APROBADO">Aprobados</option>
          <option value="RECHAZADO">Rechazados</option>
        </Select>
      </div>
      {admin && (q.data?.resumen.length ?? 0) > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {q.data?.resumen.map((r) => <Stat key={r.usuarioId} etiqueta={r.nombre} valor={money(r.aprobado)} nota={r.pendiente > 0 ? `Por aprobar: ${money(r.pendiente)}` : 'Aprobado'} />)}
        </div>
      )}
      <ErrorMsg e={q.error ?? error} />
      {q.isLoading && <Cargando />}
      <Card className="!p-0">
        <Tabla cabeceras={['Fecha', 'Persona', 'Categoría', 'Nota', 'Monto', 'Estado', '']} vacio={q.data?.items.length === 0 ? 'Sin gastos registrados' : undefined}>
          {q.data?.items.map((g) => (
            <tr key={g.id}>
              <Td>{fechaHora(g.fecha)}</Td>
              <Td>{g.usuario.nombre}</Td>
              <Td>{CATEGORIAS[g.categoria]}</Td>
              <Td>{g.nota ?? '—'}{g.motivoRechazo && <span className="block text-xs text-red-700">Rechazado: {g.motivoRechazo}</span>}</Td>
              <Td className="font-semibold"><Dinero v={g.monto} /></Td>
              <Td><Badge tono={tono(g.estado)}>{g.estado === 'PENDIENTE' ? 'por aprobar' : g.estado.toLowerCase()}</Badge>{g.rendicionId && <span className="ml-1 text-xs text-gray-500">en corte</span>}</Td>
              <Td className="space-x-2 whitespace-nowrap text-right">
                {admin && g.estado === 'PENDIENTE' && (
                  <>
                    <button className="text-green-700 hover:underline" onClick={() => accion(`/gastos/${g.id}/revisar`, { aprobar: true })}>Aprobar</button>
                    <button className="text-red-700 hover:underline" onClick={() => { setRechazar(g); setMotivo(''); setError(undefined); }}>Rechazar</button>
                  </>
                )}
                {!g.rendicionId && (admin || (g.estado === 'PENDIENTE' && g.usuario.id === usuario?.id)) && (
                  <button className="text-gray-600 hover:underline" onClick={() => confirm('¿Eliminar este gasto?') && accion(`/gastos/${g.id}/eliminar`, {})}>Eliminar</button>
                )}
              </Td>
            </tr>
          ))}
        </Tabla>
      </Card>

      <Modal abierto={nuevo} titulo="Registrar gasto" onCerrar={() => setNuevo(false)}>
        <form onSubmit={guardar} className="space-y-3">
          <Field label="Tipo de gasto">
            <Select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
              {Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Monto"><Input type="number" step="0.01" min="0.01" required autoFocus value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} placeholder="200" /></Field>
          <Field label="Nota (opcional)"><Textarea value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej. gasolina ruta norte" /></Field>
          {!admin && <p className="text-xs text-gray-500">Quedará por aprobar; al aprobarse se descuenta en tu próximo corte.</p>}
          <ErrorMsg e={error} />
          <Button type="submit" className="w-full">Guardar gasto</Button>
        </form>
      </Modal>

      <Modal abierto={!!rechazar} titulo="Rechazar gasto" onCerrar={() => setRechazar(null)}>
        <div className="space-y-3">
          <Field label="Motivo"><Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
          <ErrorMsg e={error} />
          <Button variante="peligro" disabled={motivo.trim().length < 3} onClick={() => accion(`/gastos/${rechazar!.id}/revisar`, { aprobar: false, motivo }, () => setRechazar(null))}>Rechazar</Button>
        </div>
      </Modal>
    </>
  );
}

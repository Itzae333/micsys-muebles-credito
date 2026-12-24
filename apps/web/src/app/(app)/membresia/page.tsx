'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ModoFirma } from '@muebles/shared';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { fecha, fechaDia, money } from '@/lib/format';
import { Alerta, Badge, Button, Card, Cargando, Dinero, ErrorMsg, Field, Select, Tabla, Td, Titulo } from '@/components/ui';

interface M {
  negocio: { nombre: string; estado: string; vigenteHasta: string | null; vigente: boolean; firmaCobro: ModoFirma; firmaVenta: ModoFirma };
  plan: { nombre: string; precioMensual: string; maxUsuarios: number | null; maxClientes: number | null; maxVentasMes: number | null };
  uso: { usuarios: number; clientes: number; ventasMes: number };
  pagos: Array<{ id: string; monto: string; periodoDesde: string; periodoHasta: string; referencia: string | null; creadoEn: string }>;
}

function Uso({ etiqueta, usado, limite }: { etiqueta: string; usado: number; limite: number | null }) {
  const pct = limite ? Math.min(100, (usado / limite) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{etiqueta}</span>
        <span className="tabular-nums">
          {usado} / {limite ?? '∞'}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full ${pct >= 90 ? 'bg-red-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const MODOS: Array<[ModoFirma, string]> = [
  ['NO', 'No pedir firma'],
  ['OPCIONAL', 'Opcional (se puede omitir)'],
  ['OBLIGATORIA', 'Obligatoria'],
];

/** Firma del cliente en la pantalla del celular: en cada cobro y al vender. Solo el dueño la cambia. */
function ConfigFirmas({ inicial }: { inicial: { firmaCobro: ModoFirma; firmaVenta: ModoFirma } }) {
  const qc = useQueryClient();
  const [cobro, setCobro] = useState(inicial.firmaCobro);
  const [venta, setVenta] = useState(inicial.firmaVenta);
  const m = useMutation({
    mutationFn: () => api('/membresia/firmas', { method: 'PATCH', body: { firmaCobro: cobro, firmaVenta: venta } }),
    onSuccess: () => void Promise.all([qc.invalidateQueries({ queryKey: ['membresia'] }), qc.invalidateQueries({ queryKey: ['membresia-detalle'] })]),
  });
  return (
    <Card titulo="Firma del cliente en pantalla" className="lg:col-span-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Al registrar un cobro" hint="Firma de quien pagó; sale impresa en el recibo.">
          <Select value={cobro} onChange={(e) => setCobro(e.target.value as ModoFirma)}>
            {MODOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Al vender" hint="Firma del cliente en el contrato y el pagaré. Obligatoria = no se puede marcar la entrega sin ella.">
          <Select value={venta} onChange={(e) => setVenta(e.target.value as ModoFirma)}>
            {MODOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </Select>
        </Field>
      </div>
      <ErrorMsg e={m.error} />
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={() => m.mutate()} disabled={m.isPending || (cobro === inicial.firmaCobro && venta === inicial.firmaVenta && !m.isSuccess)}>
          {m.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
        {m.isSuccess && <span className="text-sm text-green-700">Guardado</span>}
      </div>
    </Card>
  );
}

export default function Membresia() {
  const { usuario } = useAuth();
  const q = useQuery({ queryKey: ['membresia-detalle'], queryFn: () => api<M>('/membresia') });
  const m = q.data;
  if (q.isLoading) return <Cargando />;
  if (!m) return <ErrorMsg e={q.error} />;
  return (
    <>
      <Titulo>Membresía</Titulo>
      {!m.negocio.vigente && (
        <div className="mb-4">
          <Alerta>La membresía no está vigente. Puedes consultar tu información, pero no registrar movimientos hasta renovar.</Alerta>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card titulo="Tu plan">
          <p className="text-2xl font-semibold">
            {m.plan.nombre} <span className="text-base font-normal text-gray-500">{money(m.plan.precioMensual)}/mes</span>
          </p>
          <p className="mt-1 text-sm">
            Estado: <Badge tono={m.negocio.vigente ? 'verde' : 'rojo'}>{m.negocio.estado.toLowerCase()}</Badge> · vigente hasta{' '}
            <b>{fechaDia(m.negocio.vigenteHasta)}</b>
          </p>
          <p className="mt-4 text-sm text-gray-600">
            Para renovar o cambiar de plan, comunícate con soporte y menciona el nombre de tu negocio: <b>{m.negocio.nombre}</b>.
          </p>
        </Card>
        <Card titulo="Uso del plan">
          <div className="space-y-4">
            <Uso etiqueta="Usuarios activos" usado={m.uso.usuarios} limite={m.plan.maxUsuarios} />
            <Uso etiqueta="Clientes" usado={m.uso.clientes} limite={m.plan.maxClientes} />
            <Uso etiqueta="Ventas este mes" usado={m.uso.ventasMes} limite={m.plan.maxVentasMes} />
          </div>
        </Card>
        {usuario?.rol === 'DUENO' && <ConfigFirmas inicial={m.negocio} />}
        <Card titulo="Pagos de membresía" className="lg:col-span-2">
          <Tabla cabeceras={['Registrado', 'Periodo', 'Monto', 'Referencia']} vacio={m.pagos.length ? undefined : 'Aún no hay pagos registrados'}>
            {m.pagos.map((p) => (
              <tr key={p.id}>
                <Td>{fecha(p.creadoEn)}</Td>
                <Td>
                  {fechaDia(p.periodoDesde)} – {fechaDia(p.periodoHasta)}
                </Td>
                <Td>
                  <Dinero v={p.monto} />
                </Td>
                <Td>{p.referencia ?? '—'}</Td>
              </tr>
            ))}
          </Tabla>
        </Card>
      </div>
    </>
  );
}

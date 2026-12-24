'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, qs } from '@/lib/api';
import { hoyISO, money } from '@/lib/format';
import { Barras, Card, Cargando, Dinero, ErrorMsg, Input, Stat, Tabla, Td, Titulo } from '@/components/ui';

interface Dash {
  ventas: { cantidad: number; total: number; costo: number; margenBruto: number };
  cobranza: { cobrado: number; enganches: number; abonos: number; esperado: number; porRendir: number };
  cartera: { saldoPorCobrar: number; cuentasActivas: number; vencido: number; clientesConAtraso: number };
  comisionesPendientes: number;
  rankingVendedores: Array<{ usuarioId: string; nombre: string; ventas: number; total: number }>;
  rankingCobradores: Array<{ usuarioId: string; nombre: string; abonos: number; total: number }>;
  serieCobranza: Array<{ dia: string; total: number }>;
}

export default function Dashboard() {
  const hoy = hoyISO();
  const [desde, setDesde] = useState(hoy.slice(0, 8) + '01');
  const [hasta, setHasta] = useState(hoy);
  const q = useQuery({ queryKey: ['dashboard', desde, hasta], queryFn: () => api<Dash>(`/reportes/dashboard${qs({ desde, hasta })}`) });
  const d = q.data;

  return (
    <>
      <Titulo
        acciones={
          <div className="flex items-center gap-2 text-sm">
            <Input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className="w-auto" />
            <span>a</span>
            <Input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className="w-auto" />
          </div>
        }
      >
        Resumen del negocio
      </Titulo>
      <ErrorMsg e={q.error} />
      {q.isLoading && <Cargando />}
      {d && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat etiqueta="Vendido" valor={money(d.ventas.total)} nota={`${d.ventas.cantidad} ventas · margen ${money(d.ventas.margenBruto)}`} />
            <Stat etiqueta="Cobrado" valor={money(d.cobranza.cobrado)} tono="ok" nota={`Esperado en el periodo: ${money(d.cobranza.esperado)}`} />
            <Stat etiqueta="Cartera por cobrar" valor={money(d.cartera.saldoPorCobrar)} nota={`${d.cartera.cuentasActivas} cuentas activas`} />
            <Stat etiqueta="Vencido" valor={money(d.cartera.vencido)} tono={d.cartera.vencido > 0 ? 'alerta' : 'neutro'} nota={`${d.cartera.clientesConAtraso} clientes con atraso`} />
            <Stat etiqueta="Por rendir (en la calle)" valor={money(d.cobranza.porRendir)} nota={<Link href="/rendiciones" className="underline">Hacer corte</Link>} />
            <Stat etiqueta="Comisiones pendientes" valor={money(d.comisionesPendientes)} nota={<Link href="/comisiones" className="underline">Ver comisiones</Link>} />
            <Stat etiqueta="Enganches cobrados" valor={money(d.cobranza.enganches)} />
            <Stat etiqueta="Abonos cobrados" valor={money(d.cobranza.abonos)} />
          </div>

          <Card titulo="Cobranza por día">
            <Barras datos={d.serieCobranza.map((s) => ({ etiqueta: s.dia, valor: s.total }))} />
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card titulo="¿Quién vendió más?">
              <Tabla cabeceras={['Vendedor', 'Ventas', 'Total']} vacio={d.rankingVendedores.length ? undefined : 'Sin ventas en el periodo'}>
                {d.rankingVendedores.map((r) => (
                  <tr key={r.usuarioId}>
                    <Td>{r.nombre}</Td>
                    <Td>{r.ventas}</Td>
                    <Td><Dinero v={r.total} /></Td>
                  </tr>
                ))}
              </Tabla>
            </Card>
            <Card titulo="¿Quién cobró más?" acciones={<Link href="/abonos" className="text-sm text-brand-700 underline">Ver cobros</Link>}>
              <Tabla cabeceras={['Cobrador', 'Abonos', 'Total']} vacio={d.rankingCobradores.length ? undefined : 'Sin cobros en el periodo'}>
                {d.rankingCobradores.map((r) => (
                  <tr key={r.usuarioId}>
                    <Td>{r.nombre}</Td>
                    <Td>{r.abonos}</Td>
                    <Td><Dinero v={r.total} /></Td>
                  </tr>
                ))}
              </Tabla>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

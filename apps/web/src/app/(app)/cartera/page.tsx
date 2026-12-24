'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { Badge, Card, Cargando, Dinero, ErrorMsg, Stat, Tabla, Td, Titulo } from '@/components/ui';

interface Cartera {
  total: number;
  antiguedad: Array<{ rango: string; monto: number }>;
  cuentas: Array<{
    ventaId: string;
    folio: number;
    cliente: { nombre: string; telefono: string | null; domicilio: string };
    cobrador: string | null;
    vendedor: string;
    saldo: number;
    vencido: number;
    diasAtraso: number;
    cuotasVencidas: number;
  }>;
}

export default function CarteraVencida() {
  const q = useQuery({ queryKey: ['cartera'], queryFn: () => api<Cartera>('/reportes/cartera') });
  const c = q.data;
  return (
    <>
      <Titulo>Cartera vencida</Titulo>
      <ErrorMsg e={q.error} />
      {q.isLoading && <Cargando />}
      {c && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat etiqueta="Total vencido" valor={money(c.total)} tono={c.total > 0 ? 'alerta' : 'ok'} nota={`${c.cuentas.length} cuentas`} />
            {c.antiguedad.map((a) => (
              <Stat key={a.rango} etiqueta={`${a.rango} días`} valor={money(a.monto)} />
            ))}
          </div>
          <Card className="!p-0">
            <Tabla
              cabeceras={['Atraso', 'Venta', 'Cliente', 'Teléfono', 'Domicilio', 'Cobrador', 'Pagos vencidos', 'Vencido', 'Saldo']}
              vacio={c.cuentas.length ? undefined : '✓ No hay cuentas atrasadas'}
            >
              {c.cuentas.map((x) => (
                <tr key={x.ventaId}>
                  <Td>
                    <Badge tono={x.diasAtraso > 30 ? 'rojo' : x.diasAtraso > 7 ? 'ambar' : 'gris'}>{x.diasAtraso} d</Badge>
                  </Td>
                  <Td>
                    <Link href={`/ventas/${x.ventaId}`} className="text-brand-700 hover:underline">
                      #{x.folio}
                    </Link>
                  </Td>
                  <Td>{x.cliente.nombre}</Td>
                  <Td>
                    {x.cliente.telefono ? (
                      <a href={`tel:${x.cliente.telefono}`} className="text-brand-700">
                        {x.cliente.telefono}
                      </a>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td>{x.cliente.domicilio}</Td>
                  <Td>{x.cobrador ?? 'Sin asignar'}</Td>
                  <Td>{x.cuotasVencidas}</Td>
                  <Td className="font-semibold text-red-700">
                    <Dinero v={x.vencido} />
                  </Td>
                  <Td>
                    <Dinero v={x.saldo} />
                  </Td>
                </tr>
              ))}
            </Tabla>
          </Card>
        </>
      )}
    </>
  );
}

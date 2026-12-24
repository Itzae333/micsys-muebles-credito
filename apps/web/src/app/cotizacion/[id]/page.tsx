'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fecha, fechaDia, money } from '@/lib/format';
import { Button, Cargando, ErrorMsg } from '@/components/ui';

interface Cot {
  folio: number;
  fecha: string;
  vigenteHasta: string;
  estadoEfectivo: string;
  nombreCliente: string;
  telefonoCliente: string | null;
  total: string;
  enganche: string;
  numPagos: number;
  montoPago: string;
  periodicidad: string;
  fechaPrimerPago: string;
  notas: string | null;
  negocio: { nombre: string };
  vendedor: { nombre: string; telefono: string | null };
  items: Array<{ id: string; cantidad: number; precioCredito: string; producto: { nombre: string } }>;
}

const PERIODO: Record<string, string> = { SEMANAL: 'semanales', QUINCENAL: 'quincenales', MENSUAL: 'mensuales' };

/** Cotización imprimible (carta) para entregar o compartir con el cliente. */
export default function CotizacionImprimible() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['cotizacion', id], queryFn: () => api<Cot>(`/cotizaciones/${id}`) });
  if (q.isLoading) return <Cargando />;
  const c = q.data;
  if (!c) return <div className="p-4"><ErrorMsg e={q.error} /></div>;
  const financiado = Number(c.total) - Number(c.enganche);
  const texto = `Cotización #${c.folio} de ${c.negocio.nombre} para ${c.nombreCliente}: total ${money(c.total)}, enganche ${money(c.enganche)}, ${c.numPagos} pagos ${PERIODO[c.periodicidad]} de ${money(c.montoPago)}. Vigente hasta ${fecha(c.vigenteHasta)}.`;

  return (
    <main className="mx-auto max-w-2xl bg-white p-6 text-sm print:p-0">
      <header className="flex items-start justify-between border-b pb-3">
        <div>
          <h1 className="text-xl font-bold">{c.negocio.nombre}</h1>
          <p className="text-gray-600">Cotización de venta a crédito</p>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold">No. {c.folio}</div>
          <div>{fecha(c.fecha)}</div>
          {c.estadoEfectivo === 'VENCIDA' && <div className="font-bold text-red-700">VENCIDA</div>}
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-4">
        <div><div className="text-xs text-gray-500">Cliente</div><div className="font-medium">{c.nombreCliente}</div>{c.telefonoCliente && <div>{c.telefonoCliente}</div>}</div>
        <div><div className="text-xs text-gray-500">Te atendió</div><div className="font-medium">{c.vendedor.nombre}</div>{c.vendedor.telefono && <div>{c.vendedor.telefono}</div>}</div>
      </section>

      <table className="mt-4 w-full">
        <thead><tr className="border-b text-left text-xs text-gray-500"><th className="py-1">Producto</th><th className="text-right">Cant.</th><th className="text-right">Precio</th><th className="text-right">Importe</th></tr></thead>
        <tbody>
          {c.items.map((i) => (
            <tr key={i.id} className="border-b">
              <td className="py-1.5">{i.producto.nombre}</td>
              <td className="text-right">{i.cantidad}</td>
              <td className="text-right">{money(i.precioCredito)}</td>
              <td className="text-right">{money(Number(i.precioCredito) * i.cantidad)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="mt-4 ml-auto w-full max-w-xs space-y-1">
        <div className="flex justify-between"><span>Total a crédito</span><b>{money(c.total)}</b></div>
        <div className="flex justify-between"><span>Enganche</span><span>{money(c.enganche)}</span></div>
        <div className="flex justify-between border-t pt-1"><span>A financiar</span><span>{money(financiado)}</span></div>
      </section>

      <section className="mt-4 rounded-lg border-2 border-gray-800 p-3 text-center">
        <div className="text-xs uppercase text-gray-500">Tu plan de pagos</div>
        <div className="text-2xl font-bold">{c.numPagos} pagos {PERIODO[c.periodicidad]} de {money(c.montoPago)}</div>
        <div className="text-gray-600">Primer pago: {fechaDia(c.fechaPrimerPago)}</div>
      </section>

      {c.notas && <p className="mt-3"><b>Notas:</b> {c.notas}</p>}
      <p className="mt-4 text-xs text-gray-600">Cotización vigente hasta el {fecha(c.vigenteHasta)}. Precios y disponibilidad sujetos a cambio después de esa fecha. Esta cotización no es un contrato de venta.</p>

      <div className="mt-6 flex flex-wrap gap-2 print:hidden">
        <Button className="flex-1" onClick={() => window.print()}>Imprimir</Button>
        <a className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-center text-sm font-medium hover:bg-gray-50" target="_blank" rel="noreferrer" href={`https://wa.me/${(c.telefonoCliente ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`}>Enviar por WhatsApp</a>
      </div>
    </main>
  );
}

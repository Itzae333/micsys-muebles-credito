'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fechaHora, money } from '@/lib/format';
import { Button, Cargando, ErrorMsg } from '@/components/ui';

interface Recibo {
  folioRecibo: number;
  fecha: string;
  monto: string;
  tipo: string;
  metodo: string;
  pagadoPor: string;
  nota: string | null;
  anulado: boolean;
  negocio: string;
  cobradoPor: { nombre: string };
  firma: { imagen: string; firmante: string; creadaEn: string } | null;
  venta: { folio: number; saldo: string; total: string; cliente: { nombre: string; domicilio: string } };
}

/** Recibo en formato angosto (ticket), pensado para imprimir o compartir en captura. */
export default function ReciboPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['recibo', id], queryFn: () => api<Recibo>(`/abonos/${id}/recibo`) });
  if (q.isLoading) return <Cargando />;
  const r = q.data;
  if (!r) return <div className="p-4"><ErrorMsg e={q.error} /></div>;
  return (
    <main className="mx-auto max-w-xs p-4 font-mono text-sm print:p-0">
      <div className="space-y-1 text-center">
        <div className="text-base font-bold">{r.negocio}</div>
        <div>RECIBO DE {r.tipo === 'ENGANCHE' ? 'ENGANCHE' : 'PAGO'} #{r.folioRecibo}</div>
        {r.anulado && <div className="font-bold text-red-700">*** ANULADO ***</div>}
      </div>
      <hr className="my-3 border-dashed border-gray-400" />
      <dl className="space-y-1">
        <div>Fecha: {fechaHora(r.fecha)}</div>
        <div>Cliente: {r.venta.cliente.nombre}</div>
        <div>Venta: #{r.venta.folio}</div>
        <div>Pagó: {r.pagadoPor}</div>
        <div>Forma: {r.metodo.toLowerCase()}</div>
      </dl>
      <hr className="my-3 border-dashed border-gray-400" />
      <div className="flex justify-between text-lg font-bold"><span>IMPORTE</span><span>{money(r.monto)}</span></div>
      <div className="mt-1 flex justify-between"><span>Saldo restante</span><span>{money(r.venta.saldo)}</span></div>
      {r.nota && <p className="mt-2">Nota: {r.nota}</p>}
      {r.firma && (
        <>
          <hr className="my-3 border-dashed border-gray-400" />
          <img src={r.firma.imagen} alt={`Firma de ${r.firma.firmante}`} className="mx-auto h-20 w-auto" />
          <div className="border-t border-gray-500 pt-1 text-center text-xs">{r.firma.firmante}<br />Firmó en pantalla · {fechaHora(r.firma.creadaEn)}</div>
        </>
      )}
      <hr className="my-3 border-dashed border-gray-400" />
      <div className="text-center">Recibió: {r.cobradoPor.nombre}<br />¡Gracias por su pago!</div>
      <div className="mt-6 flex gap-2 print:hidden">
        <Button className="flex-1" onClick={() => window.print()}>Imprimir</Button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <Button variante="secundario" className="flex-1" onClick={() => navigator.share({ title: `Recibo #${r.folioRecibo}`, text: `Recibo #${r.folioRecibo} de ${r.negocio}: ${money(r.monto)} de ${r.venta.cliente.nombre}. Saldo: ${money(r.venta.saldo)}` })}>Compartir</Button>
        )}
      </div>
    </main>
  );
}

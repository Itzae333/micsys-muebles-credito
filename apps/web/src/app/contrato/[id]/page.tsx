'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fecha, fechaDia, money } from '@/lib/format';
import { Button, Cargando, ErrorMsg } from '@/components/ui';

interface Venta {
  firma: { imagen: string } | null;
  folio: number;
  fecha: string;
  total: string;
  enganche: string;
  saldo: string;
  numPagos: number;
  montoPago: string;
  periodicidad: string;
  negocio: { nombre: string };
  cliente: { nombre: string; domicilio: string; telefono: string | null; avalNombre: string | null; avalTelefono: string | null };
  vendedor: { nombre: string };
  items: Array<{ id: string; cantidad: number; precioCredito: string; producto: { nombre: string; sku: string | null } }>;
  cuotas: Array<{ id: string; numero: number; fechaVence: string; monto: string }>;
}

const PERIODO: Record<string, string> = { SEMANAL: 'semanales', QUINCENAL: 'quincenales', MENSUAL: 'mensuales' };

/**
 * Contrato de compraventa a plazos + pagaré, imprimibles.
 * Es un formato general: conviene que un abogado lo revise y lo adapte antes de usarlo con clientes.
 */
export default function ContratoPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['venta', id], queryFn: () => api<Venta>(`/ventas/${id}`) });
  if (q.isLoading) return <Cargando />;
  const v = q.data;
  if (!v) return <div className="p-4"><ErrorMsg e={q.error} /></div>;
  const financiado = Number(v.total) - Number(v.enganche);
  const ultima = v.cuotas[v.cuotas.length - 1];

  return (
    <main className="mx-auto max-w-3xl bg-white p-6 text-[13px] leading-relaxed print:p-0">
      <div className="mb-4 print:hidden">
        <Button onClick={() => window.print()}>Imprimir contrato y pagaré</Button>
      </div>

      <h1 className="text-center text-lg font-bold uppercase">Contrato de compraventa a plazos</h1>
      <p className="text-center text-gray-600">Folio de venta {v.folio} · {fecha(v.fecha)}</p>

      <p className="mt-4 text-justify">
        Contrato que celebran, por una parte, <b>{v.negocio.nombre}</b> (en adelante “el Vendedor”), y por la otra{' '}
        <b>{v.cliente.nombre}</b>, con domicilio en {v.cliente.domicilio}{v.cliente.telefono ? `, teléfono ${v.cliente.telefono}` : ''} (en adelante “el Comprador”),
        al tenor de las siguientes cláusulas:
      </p>

      <h2 className="mt-4 font-bold">Primera. Objeto</h2>
      <p className="text-justify">El Vendedor vende al Comprador, y este adquiere, la siguiente mercancía:</p>
      <table className="my-2 w-full border-collapse">
        <thead><tr className="border-y text-left"><th className="py-1">Descripción</th><th className="text-right">Cant.</th><th className="text-right">Precio</th></tr></thead>
        <tbody>
          {v.items.map((i) => (
            <tr key={i.id} className="border-b"><td className="py-1">{i.producto.nombre}{i.producto.sku ? ` (${i.producto.sku})` : ''}</td><td className="text-right">{i.cantidad}</td><td className="text-right">{money(Number(i.precioCredito) * i.cantidad)}</td></tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-3 font-bold">Segunda. Precio y forma de pago</h2>
      <p className="text-justify">
        El precio total a crédito es de <b>{money(v.total)}</b>. El Comprador entrega <b>{money(v.enganche)}</b> como enganche y se obliga a pagar el saldo de{' '}
        <b>{money(financiado)}</b> en <b>{v.numPagos}</b> pagos {PERIODO[v.periodicidad]} de <b>{money(v.montoPago)}</b>
        {ultima && Number(ultima.monto) !== Number(v.montoPago) ? ` (el último pago es de ${money(ultima.monto)})` : ''}, del {fechaDia(v.cuotas[0]?.fechaVence)} al {fechaDia(ultima?.fechaVence)}.
        Los pagos se harán en efectivo o por el medio que el Vendedor acepte, contra recibo.
      </p>

      <h2 className="mt-3 font-bold">Tercera. Entrega</h2>
      <p className="text-justify">La mercancía se entrega al Comprador en el domicilio indicado, en buen estado, quien la recibe de conformidad al firmar este contrato.</p>

      <h2 className="mt-3 font-bold">Cuarta. Reserva de dominio</h2>
      <p className="text-justify">La propiedad de la mercancía se transmite al Comprador hasta que haya pagado la totalidad del precio. Mientras tanto, el Comprador conserva la mercancía en depósito y no podrá venderla, gravarla ni trasladarla sin autorización del Vendedor.</p>

      <h2 className="mt-3 font-bold">Quinta. Incumplimiento</h2>
      <p className="text-justify">La falta de pago de los abonos pactados faculta al Vendedor para exigir el saldo pendiente o, en su caso, recuperar la mercancía, conforme a la ley aplicable.</p>

      <h2 className="mt-3 font-bold">Sexta. Aval</h2>
      <p className="text-justify">{v.cliente.avalNombre ? <>Comparece como obligado solidario <b>{v.cliente.avalNombre}</b>{v.cliente.avalTelefono ? `, teléfono ${v.cliente.avalTelefono}` : ''}, quien responde del cumplimiento de las obligaciones del Comprador.</> : 'Sin aval.'}</p>

      <h2 className="mt-3 font-bold">Séptima. Jurisdicción</h2>
      <p className="text-justify">Para la interpretación y cumplimiento de este contrato las partes se someten a los tribunales competentes del domicilio del Vendedor.</p>

      <div className="mt-10 grid grid-cols-3 gap-6 text-center">
        <div><div className="border-t border-black pt-1">{v.negocio.nombre}<br /><span className="text-xs text-gray-600">Atendió: {v.vendedor.nombre}</span></div></div>
        <div>
          {v.firma && (
            <img src={v.firma.imagen} alt="Firma del Comprador" className="mb-[-6px] h-14 w-auto" />
          )}
          <div className="border-t border-black pt-1">{v.cliente.nombre}<br /><span className="text-xs text-gray-600">El Comprador</span></div>
        </div>
        <div><div className="border-t border-black pt-1">{v.cliente.avalNombre ?? 'Aval'}<br /><span className="text-xs text-gray-600">Obligado solidario</span></div></div>
      </div>

      <h2 className="mt-8 font-bold">Calendario de pagos</h2>
      <div className="mt-1 columns-2 gap-6 text-xs sm:columns-3">
        {v.cuotas.map((c) => <div key={c.id} className="flex justify-between border-b py-0.5"><span>{c.numero}. {fechaDia(c.fechaVence)}</span><span>{money(c.monto)}</span></div>)}
      </div>

      {/* Pagaré en hoja aparte al imprimir */}
      <section className="mt-10 break-before-page rounded border-2 border-black p-5 print:mt-0">
        <h1 className="text-center text-lg font-bold uppercase">Pagaré</h1>
        <p className="mt-1 text-right">Bueno por <b>{money(financiado)}</b></p>
        <p className="mt-3 text-justify">
          Por este pagaré, yo <b>{v.cliente.nombre}</b>, con domicilio en {v.cliente.domicilio}, debo y me obligo a pagar incondicionalmente a la orden de{' '}
          <b>{v.negocio.nombre}</b> la cantidad de <b>{money(financiado)}</b>, en <b>{v.numPagos}</b> pagos {PERIODO[v.periodicidad]} de <b>{money(v.montoPago)}</b>,
          con vencimientos del {fechaDia(v.cuotas[0]?.fechaVence)} al {fechaDia(ultima?.fechaVence)}, conforme al calendario del contrato de compraventa a plazos folio {v.folio}.
        </p>
        <p className="mt-2 text-justify">La falta de pago de cualquiera de los abonos en su fecha hará exigible el saldo pendiente. Lugar y fecha de suscripción: ____________________, a {fecha(v.fecha)}.</p>
        <div className="mt-6 w-64 text-center">{v.firma && (
            <img src={v.firma.imagen} alt="Firma del suscriptor" className="mx-auto mb-[-6px] h-14 w-auto" />
          )}</div>
        <div className="w-64 border-t border-black pt-1 text-center">{v.cliente.nombre}<br /><span className="text-xs text-gray-600">Suscriptor</span></div>
      </section>

      <p className="mt-6 text-xs text-gray-500 print:hidden">Formato general de ejemplo. Revísalo con un abogado y ajústalo (recargos, jurisdicción, reserva de dominio) antes de usarlo con clientes. La firma en pantalla sirve como evidencia; para el pagaré como título de crédito consulta si conviene además la firma autógrafa en papel.</p>
    </main>
  );
}

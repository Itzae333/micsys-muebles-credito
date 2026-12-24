'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { aCentavos, fechaCuota, generarCuotas } from '@muebles/shared';
import { api } from '@/lib/api';
import { fechaDia, hoyISO, money } from '@/lib/format';
import { Alerta, Button, Card, ErrorMsg, Field, Input, Select, Textarea, Titulo } from '@/components/ui';

interface Producto { id: string; nombre: string; precioCredito: string; precioContado: string; stock: number }
interface ClienteLite { id: string; nombre: string; domicilio: string }
interface Linea { productoId: string; cantidad: number; precio: string }

/** Cotizador: sirve también como simulador (el plan se calcula en vivo antes de guardar). */
export default function NuevaCotizacion() {
  const router = useRouter();
  const clientes = useQuery({ queryKey: ['clientes', ''], queryFn: () => api<ClienteLite[]>('/clientes') });
  const productos = useQuery({ queryKey: ['productos'], queryFn: () => api<Producto[]>('/productos') });

  const [clienteId, setClienteId] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([{ productoId: '', cantidad: 1, precio: '' }]);
  const [enganche, setEnganche] = useState('0');
  const [numPagos, setNumPagos] = useState('40');
  const [montoPago, setMontoPago] = useState('');
  const [periodicidad, setPeriodicidad] = useState<'SEMANAL' | 'QUINCENAL' | 'MENSUAL'>('SEMANAL');
  const [primerPago, setPrimerPago] = useState(() => new Date(Date.now() - 6 * 3600e3 + 7 * 86_400_000).toISOString().slice(0, 10));
  const [vigencia, setVigencia] = useState('7');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);

  const prod = (id: string) => productos.data?.find((p) => p.id === id);
  const total = lineas.reduce((s, l) => s + aCentavos(l.precio || 0) * l.cantidad, 0);
  const contado = lineas.reduce((s, l) => s + aCentavos(prod(l.productoId)?.precioContado ?? 0) * l.cantidad, 0);
  const engancheC = aCentavos(enganche || 0);
  const financiado = total - engancheC;
  const n = Number(numPagos) || 0;

  const plan = useMemo(() => {
    if (total <= 0 || n < 1 || !montoPago) return null;
    try {
      return { cuotas: generarCuotas({ totalCents: total, engancheCents: engancheC, numPagos: n, montoPagoCents: aCentavos(montoPago), periodicidad, fechaPrimerPago: new Date(primerPago + 'T00:00:00Z') }) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [total, engancheC, n, montoPago, periodicidad, primerPago]);

  // El pago se calcula solo (redondeado hacia arriba al peso) mientras el vendedor no lo escriba a mano.
  const sugerido = financiado > 0 && n > 0 ? Math.ceil(financiado / n / 100) : 0;
  const [montoManual, setMontoManual] = useState(false);
  useEffect(() => {
    if (!montoManual) setMontoPago(sugerido > 0 ? String(sugerido) : '');
  }, [sugerido, montoManual]);
  function sugerir() {
    setMontoManual(false);
    if (sugerido > 0) setMontoPago(String(sugerido));
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!clienteId && nombre.trim().length < 2) return setError(new Error('Elige un cliente o escribe el nombre del prospecto'));
    if (lineas.some((l) => !l.productoId)) return setError(new Error('Elige el producto de cada renglón'));
    setEnviando(true);
    try {
      const c = await api<{ id: string }>('/cotizaciones', {
        body: {
          clienteId: clienteId || undefined,
          nombreCliente: clienteId ? undefined : nombre.trim(),
          telefonoCliente: clienteId ? undefined : telefono.trim() || undefined,
          items: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad, precioCredito: Number(l.precio) })),
          enganche: Number(enganche) || 0,
          numPagos: n,
          montoPago: Number(montoPago),
          periodicidad,
          fechaPrimerPago: primerPago,
          vigenciaDias: Number(vigencia) || 7,
          notas: notas.trim() || undefined,
        },
      });
      router.replace(`/cotizaciones/${c.id}`);
    } catch (err) {
      setError(err);
      setEnviando(false);
    }
  }

  return (
    <>
      <Titulo>Nueva cotización</Titulo>
      <form onSubmit={enviar} className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card titulo="Cliente">
            <div className="space-y-3">
              <Select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">Prospecto (aún no es cliente)</option>
                {clientes.data?.map((c) => <option key={c.id} value={c.id}>{c.nombre} — {c.domicilio}</option>)}
              </Select>
              {!clienteId && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Nombre del prospecto"><Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre completo" /></Field>
                  <Field label="Teléfono"><Input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Opcional" /></Field>
                </div>
              )}
            </div>
          </Card>

          <Card titulo="Productos">
            <div className="space-y-3">
              {lineas.map((l, i) => (
                <div key={i} className="grid grid-cols-12 gap-2">
                  <Select
                    className="col-span-12 sm:col-span-6"
                    value={l.productoId}
                    onChange={(e) => {
                      const p = prod(e.target.value);
                      setLineas(lineas.map((x, j) => (j === i ? { ...x, productoId: e.target.value, precio: p ? String(Number(p.precioCredito)) : '' } : x)));
                    }}
                  >
                    <option value="">Producto…</option>
                    {productos.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.stock} en stock)</option>)}
                  </Select>
                  <Input className="col-span-4 sm:col-span-2" type="number" min={1} value={l.cantidad} onChange={(e) => setLineas(lineas.map((x, j) => (j === i ? { ...x, cantidad: Math.max(1, Number(e.target.value)) } : x)))} aria-label="Cantidad" placeholder="Cant." />
                  <Input className="col-span-6 sm:col-span-3" type="number" step="0.01" min="0" value={l.precio} onChange={(e) => setLineas(lineas.map((x, j) => (j === i ? { ...x, precio: e.target.value } : x)))} aria-label="Precio a crédito" placeholder="Precio a crédito" />
                  <Button type="button" variante="fantasma" className="col-span-2 sm:col-span-1" onClick={() => setLineas(lineas.length > 1 ? lineas.filter((_, j) => j !== i) : lineas)} aria-label="Quitar">✕</Button>
                </div>
              ))}
              <Button type="button" variante="secundario" tam="sm" onClick={() => setLineas([...lineas, { productoId: '', cantidad: 1, precio: '' }])}>+ Agregar producto</Button>
            </div>
          </Card>

          <Card titulo="Plan de pagos">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Enganche"><Input type="number" step="0.01" min="0" value={enganche} onChange={(e) => setEnganche(e.target.value)} /></Field>
              <Field label="Periodicidad">
                <Select value={periodicidad} onChange={(e) => setPeriodicidad(e.target.value as typeof periodicidad)}>
                  <option value="SEMANAL">Semanal</option>
                  <option value="QUINCENAL">Quincenal</option>
                  <option value="MENSUAL">Mensual</option>
                </Select>
              </Field>
              <Field label="Número de pagos"><Input type="number" min={1} max={260} value={numPagos} onChange={(e) => setNumPagos(e.target.value)} /></Field>
              <Field label="Monto de cada pago" hint={montoManual ? (sugerido > 0 ? `Lo escribiste tú. Con estos datos el pago sería ${money(sugerido)}: toca Calcular para usarlo.` : undefined) : sugerido > 0 ? `Calculado automáticamente (${n} pagos). Puedes cambiarlo.` : 'Agrega el producto y el número de pagos para calcularlo.'}>
                <div className="flex gap-2">
                  <Input type="number" step="0.01" min="0.01" required value={montoPago} onChange={(e) => { setMontoManual(true); setMontoPago(e.target.value); }} />
                  <Button type="button" variante="secundario" onClick={sugerir}>Calcular</Button>
                </div>
              </Field>
              <Field label="Fecha del primer pago"><Input type="date" required min={hoyISO()} value={primerPago} onChange={(e) => setPrimerPago(e.target.value)} /></Field>
              <Field label="Vigencia de la cotización (días)"><Input type="number" min={1} max={90} value={vigencia} onChange={(e) => setVigencia(e.target.value)} /></Field>
            </div>
            <div className="mt-3"><Field label="Notas"><Textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Condiciones, entrega estimada…" /></Field></div>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card titulo="Simulación">
            <dl className="space-y-2 text-sm">
              {contado > 0 && <div className="flex justify-between text-gray-500"><dt>Precio de contado</dt><dd>{money(contado / 100)}</dd></div>}
              <div className="flex justify-between"><dt>Total a crédito</dt><dd className="font-semibold">{money(total / 100)}</dd></div>
              <div className="flex justify-between"><dt>Enganche</dt><dd>− {money(engancheC / 100)}</dd></div>
              <div className="flex justify-between border-t pt-2"><dt>A financiar</dt><dd className="font-semibold">{money(financiado / 100)}</dd></div>
              {plan && 'cuotas' in plan && plan.cuotas && (
                <>
                  <div className="flex justify-between"><dt>{n} pagos de</dt><dd>{money(Number(montoPago))}</dd></div>
                  {plan.cuotas[n - 1].montoCents !== aCentavos(montoPago) && <div className="flex justify-between"><dt>Último pago</dt><dd>{money(plan.cuotas[n - 1].montoCents / 100)}</dd></div>}
                  <div className="flex justify-between"><dt>Primer pago</dt><dd>{fechaDia(plan.cuotas[0].fechaVence)}</dd></div>
                  <div className="flex justify-between"><dt>Último vence</dt><dd>{fechaDia(fechaCuota(new Date(primerPago + 'T00:00:00Z'), periodicidad, n - 1))}</dd></div>
                </>
              )}
            </dl>
            {plan && 'error' in plan && <div className="mt-3"><Alerta tono="ambar">{plan.error}</Alerta></div>}
            <div className="mt-4 space-y-2">
              <ErrorMsg e={error} />
              <Button type="submit" tam="lg" className="w-full" disabled={enviando || !plan || 'error' in plan}>{enviando ? 'Guardando…' : 'Guardar cotización'}</Button>
            </div>
          </Card>
        </aside>
      </form>
    </>
  );
}

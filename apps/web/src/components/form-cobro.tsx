'use client';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { money } from '@/lib/format';
import { useModosFirma } from '@/lib/firma-config';
import { enviarAbono } from '@/lib/offline';
import type { ResultadoAbono } from '@/lib/offline';
import { PadFirma } from './pad-firma';
import { Button, ErrorMsg, Field, Input, Select, Textarea } from './ui';

export interface CuentaCobro {
  ventaId: string;
  folio: number;
  clienteNombre: string;
  saldo: number;
  montoPago: number;
  /** Lo atrasado + lo de hoy; 0 si va al corriente. */
  sugerido: number;
  vencido: number;
}

function gps(): Promise<{ lat: number; lng: number } | undefined> {
  return new Promise((ok) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return ok(undefined);
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => ok(undefined),
      { timeout: 3000, maximumAge: 60_000 },
    );
  });
}

export function FormCobro({ cuenta, onListo }: { cuenta: CuentaCobro; onListo: (r: ResultadoAbono, monto: number) => void }) {
  const [monto, setMonto] = useState(String(Math.min(cuenta.saldo, cuenta.sugerido || cuenta.montoPago)));
  const [pagadoPor, setPagadoPor] = useState(cuenta.clienteNombre);
  const [metodo, setMetodo] = useState('EFECTIVO');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<unknown>();
  const [enviando, setEnviando] = useState(false);
  const modos = useModosFirma();
  const [firma, setFirma] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    const m = Number(monto);
    if (!(m > 0)) return setError(new Error('Captura un monto mayor a cero'));
    if (m > cuenta.saldo) return setError(new Error(`El monto excede el saldo (${money(cuenta.saldo)})`));
    if (modos.cobro === 'OBLIGATORIA' && !firma) return setError(new Error('Pide la firma de quien pagó'));
    setEnviando(true);
    try {
      const pos = await gps();
      const r = await enviarAbono(
        { ventaId: cuenta.ventaId, monto: m, metodo: metodo as never, pagadoPor: pagadoPor.trim(), nota: nota.trim() || undefined, firma: firma ?? undefined, ...pos },
        { cliente: cuenta.clienteNombre, folio: cuenta.folio },
      );
      onListo(r, m);
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  const atajos = [cuenta.montoPago, cuenta.sugerido, cuenta.saldo].filter((v, i, a) => v > 0 && a.indexOf(v) === i);

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div className="rounded-lg bg-gray-50 p-3 text-sm">
        Saldo <b>{money(cuenta.saldo)}</b> · Vencido <b className={cuenta.vencido ? 'text-red-700' : ''}>{money(cuenta.vencido)}</b> · Pago normal <b>{money(cuenta.montoPago)}</b>
      </div>
      <Field label="Monto recibido">
        <Input type="number" inputMode="decimal" step="0.01" min="0.01" required autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} className="text-lg" />
      </Field>
      <div className="flex flex-wrap gap-2">
        {atajos.map((v) => (
          <Button key={v} type="button" variante="secundario" tam="sm" onClick={() => setMonto(String(Math.min(v, cuenta.saldo)))}>
            {money(v)}
            {v === cuenta.saldo ? ' (liquidar)' : ''}
          </Button>
        ))}
      </div>
      <Field label="¿Quién pagó?" hint="Persona que entregó el dinero (titular, familiar, aval…)">
        <Input required value={pagadoPor} onChange={(e) => setPagadoPor(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {[cuenta.clienteNombre, 'Esposo(a)', 'Hijo(a)', 'Aval'].map((n) => (
          <Button key={n} type="button" variante="fantasma" tam="sm" onClick={() => setPagadoPor(n)}>
            {n}
          </Button>
        ))}
      </div>
      <Field label="Forma de pago">
        <Select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
          <option value="EFECTIVO">Efectivo</option>
          <option value="TRANSFERENCIA">Transferencia</option>
          <option value="TARJETA">Tarjeta</option>
          <option value="OTRO">Otro</option>
        </Select>
      </Field>
      <Field label="Nota (opcional)">
        <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. prometió pagar el resto el viernes" />
      </Field>
      {modos.cobro !== 'NO' && (
        <div>
          <div className="mb-1 text-sm font-medium text-gray-700">
            Firma de quien pagó {modos.cobro === 'OBLIGATORIA' ? <span className="text-red-600">*</span> : <span className="font-normal text-gray-500">(opcional)</span>}
          </div>
          <PadFirma onChange={(f) => { setFirma(f); setError(undefined); }} />
        </div>
      )}
      <ErrorMsg e={error} />
      <Button type="submit" tam="lg" disabled={enviando} className="w-full">
        {enviando ? 'Guardando…' : 'Registrar cobro'}
      </Button>
    </form>
  );
}

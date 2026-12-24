'use client';
import { money } from '@/lib/format';
import { Field, Input, Select } from './ui';

export type ModoComision = '' | 'PCT' | 'FIJO';
export interface ValorComision { modo: ModoComision; valor: string }

/** Deriva el modo a partir de lo guardado (el monto fijo tiene prioridad). */
export function leerComision(pct: string | null | undefined, fija: string | null | undefined): ValorComision {
  if (fija != null) return { modo: 'FIJO', valor: String(Number(fija)) };
  if (pct != null) return { modo: 'PCT', valor: String(Number(pct)) };
  return { modo: '', valor: '' };
}

/** Convierte a lo que espera el API; el modo que no se usa se manda en null para limpiarlo. */
export function aBody(v: ValorComision) {
  const n = Number(v.valor);
  return { pct: v.modo === 'PCT' ? n : null, fija: v.modo === 'FIJO' ? n : null };
}

export const textoComision = (pct: string | null, fija: string | null, vacio = 'del negocio') =>
  fija != null ? `${money(fija)} fijo` : pct != null ? `${Number(pct)}%` : vacio;

export function ComisionInput({ label, valor, onChange, vacioTexto = 'Usar la del negocio' }: { label: string; valor: ValorComision; onChange: (v: ValorComision) => void; vacioTexto?: string }) {
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Select value={valor.modo} onChange={(e) => onChange({ modo: e.target.value as ModoComision, valor: e.target.value ? valor.valor : '' })} className="!w-auto shrink-0">
          <option value="">{vacioTexto}</option>
          <option value="PCT">Porcentaje (%)</option>
          <option value="FIJO">Monto fijo ($)</option>
        </Select>
        {valor.modo && (
          <Input type="number" step="0.01" min="0" max={valor.modo === 'PCT' ? 100 : undefined} required value={valor.valor} onChange={(e) => onChange({ ...valor, valor: e.target.value })} placeholder={valor.modo === 'PCT' ? '5' : '50'} />
        )}
      </div>
    </Field>
  );
}

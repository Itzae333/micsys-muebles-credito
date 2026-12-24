'use client';
import { useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { money } from '@/lib/format';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

export function Button({
  variante = 'primario',
  tam = 'md',
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' | 'fantasma'; tam?: 'sm' | 'md' | 'lg' }) {
  const v = {
    primario: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/50',
    secundario: 'bg-white text-gray-800 border border-gray-300 hover:bg-gray-50 disabled:opacity-50',
    peligro: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-600/50',
    fantasma: 'text-brand-700 hover:bg-brand-50 disabled:opacity-50',
  }[variante];
  // En móvil los botones miden ≥ 40 px de alto (dedo); en escritorio vuelven a ser compactos.
  const t = { sm: 'min-h-[40px] px-3 py-1.5 text-sm sm:min-h-0 sm:px-2.5 sm:py-1', md: 'min-h-[44px] px-4 py-2 text-sm sm:min-h-0', lg: 'min-h-[48px] px-5 py-3 text-base' }[tam];
  return <button {...p} className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed', v, t, className)} />;
}

const campo = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base sm:py-2 sm:text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-gray-100';

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(campo, p.className)} />;
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(campo, p.className)} />;
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...p} className={cx(campo, p.className)} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

export function Card({ titulo, acciones, children, className }: { titulo?: ReactNode; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-xl border border-gray-200 bg-white shadow-sm', className)}>
      {(titulo || acciones) && (
        <header className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
          <h2 className="font-semibold text-gray-900">{titulo}</h2>
          <div className="flex gap-2">{acciones}</div>
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ etiqueta, valor, nota, tono }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; tono?: 'ok' | 'alerta' | 'neutro' }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{etiqueta}</div>
      <div className={cx('mt-1 text-2xl font-semibold', tono === 'alerta' && 'text-status-overdue', tono === 'ok' && 'text-status-paid')}>{valor}</div>
      {nota && <div className="mt-1 text-xs text-gray-500">{nota}</div>}
    </div>
  );
}

const tonos: Record<string, string> = {
  verde: 'bg-green-100 text-green-800',
  rojo: 'bg-red-100 text-red-800',
  ambar: 'bg-amber-100 text-amber-800',
  azul: 'bg-brand-50 text-brand-700',
  gris: 'bg-gray-100 text-gray-700',
};
export function Badge({ tono = 'gris', children }: { tono?: keyof typeof tonos; children: ReactNode }) {
  return <span className={cx('inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', tonos[tono])}>{children}</span>;
}

export const tonoVenta = (e: string) => (e === 'ACTIVA' ? 'azul' : e === 'LIQUIDADA' ? 'verde' : e === 'RECUPERADA' ? 'ambar' : 'gris');
export const tonoCotizacion = (e: string) => (e === 'VIGENTE' ? 'azul' : e === 'CONVERTIDA' ? 'verde' : e === 'VENCIDA' ? 'ambar' : 'gris');
export const tonoCobro = (e: string) => (e === 'VENCIDA' ? 'rojo' : e === 'HOY' ? 'ambar' : 'verde');

/**
 * Tabla en escritorio; en móvil (< 640 px) cada fila se vuelve una tarjeta con
 * "etiqueta: valor" (ver `.tabla-m` en globals.css), sin scroll horizontal.
 */
export function Tabla({ cabeceras, children, vacio }: { cabeceras: string[]; children: ReactNode; vacio?: string }) {
  const ref = useRef<HTMLTableElement>(null);
  // Copia el texto de cada cabecera a su celda (data-label) para el modo tarjeta.
  useEffect(() => {
    ref.current?.querySelectorAll('tbody tr').forEach((tr) => {
      Array.from(tr.children).forEach((td, i) => td.setAttribute('data-label', cabeceras[i] ?? ''));
    });
  });
  return (
    <div className="overflow-x-auto">
      <table ref={ref} className="tabla-m w-full text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
            {cabeceras.map((c, i) => (
              <th key={i} className="whitespace-nowrap px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
      {vacio && <p className="py-8 text-center text-sm text-gray-500">{vacio}</p>}
    </div>
  );
}
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cx('px-3 py-2.5', className)}><span className="tdv">{children}</span></td>;

export function Modal({ abierto, titulo, onCerrar, children, ancho = 'max-w-lg' }: { abierto: boolean; titulo: string; onCerrar: () => void; children: ReactNode; ancho?: string }) {
  useEffect(() => {
    if (!abierto) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={onCerrar}>
      <div className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl', ancho)} onMouseDown={(e) => e.stopPropagation()}>
        <header className="sticky top-0 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-3">
          <h3 className="font-semibold">{titulo}</h3>
          <button onClick={onCerrar} className="-mr-2 rounded p-2.5 text-gray-500 hover:bg-gray-100" aria-label="Cerrar">
            ✕
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Alerta({ tono = 'rojo', children }: { tono?: 'rojo' | 'ambar' | 'verde' | 'azul'; children: ReactNode }) {
  const t = { rojo: 'border-red-200 bg-red-50 text-red-800', ambar: 'border-amber-200 bg-amber-50 text-amber-900', verde: 'border-green-200 bg-green-50 text-green-800', azul: 'border-brand-100 bg-brand-50 text-brand-900' }[tono];
  return <div className={cx('rounded-lg border px-3 py-2 text-sm', t)}>{children}</div>;
}

export const Cargando = ({ texto = 'Cargando…' }: { texto?: string }) => <p className="py-8 text-center text-sm text-gray-500">{texto}</p>;
export const ErrorMsg = ({ e }: { e: unknown }) => (e ? <Alerta>{(e as Error).message}</Alerta> : null);

export function Titulo({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold sm:text-2xl">{children}</h1>
      <div className="flex flex-wrap gap-2">{acciones}</div>
    </div>
  );
}

export const Dinero = ({ v, className }: { v: number | string; className?: string }) => <span className={cx('tabular-nums', className)}>{money(v)}</span>;

/** Barras simples (sin librerías) para series de tiempo. */
export function Barras({ datos }: { datos: Array<{ etiqueta: string; valor: number }> }) {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  return (
    <div className="flex h-36 items-end gap-1" role="img" aria-label="Gráfica de cobranza diaria">
      {datos.map((d) => (
        <div key={d.etiqueta} className="group relative flex h-full flex-1 flex-col justify-end">
          <div className="min-h-[2px] rounded-t bg-brand-500 transition-colors group-hover:bg-brand-700" style={{ height: `${(d.valor / max) * 100}%` }} />
          <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white group-hover:block">
            {d.etiqueta}: {money(d.valor)}
          </div>
        </div>
      ))}
    </div>
  );
}

import type { SVGProps } from 'react';

/** Logo Abonix (isotipo + wordmark). `blanco` para fondos oscuros. */
export function Logo({ alto = 32, blanco = false, className }: { alto?: number; blanco?: boolean; className?: string }) {
  return <img src={blanco ? '/brand/logo-horizontal-blanco.svg' : '/brand/logo-horizontal.svg'} alt="Abonix" height={alto} style={{ height: alto, width: 'auto' }} className={className} />;
}

/** Iconos de la marca (24×24, trazo currentColor). */
const RUTAS = {
  resumen: 'M4 20V11M10 20V4M16 20v-7M3 20h18',
  cobranza: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  ventas: 'M3 4h2l2.5 11h10L20 7H6M9 20h.01M17 20h.01',
  cotizaciones: 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4',
  clientes: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6',
  cortes: 'M3 7h18v10H3zM12 15a3 3 0 100-6 3 3 0 000 6z',
  comisiones: 'M19 5L5 19M7 9a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z',
  cartera: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  cobros: 'M3 6h18v12H3zM3 10h18M7 15h4',
  productos: 'M5 11V7a2 2 0 012-2h10a2 2 0 012 2v4M3 12a2 2 0 014 0v2h10v-2a2 2 0 014 0v6H3z',
  rutas: 'M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM8 17h7a3 3 0 000-6H9a3 3 0 010-6h7',
  usuarios: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
  membresia: 'M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z',
  // Propio (el set de la marca no incluye gastos): surtidor de gasolina.
  gastos: 'M5 21V5a2 2 0 012-2h6a2 2 0 012 2v16M3 21h14M5 9h8M15 8l3 2v7a1.5 1.5 0 003 0V9l-3-3',
} as const;
export type NombreIcono = keyof typeof RUTAS;

export function Icono({ nombre, ...p }: { nombre: NombreIcono } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      <path d={RUTAS[nombre]} />
    </svg>
  );
}

/**
 * Lógica pura de crédito. Trabaja en CENTAVOS (enteros) para evitar errores de
 * punto flotante; los servicios convierten desde/hacia Decimal en los bordes.
 */
import type { Periodicidad } from './index';

export const aCentavos = (v: number | string): number => Math.round(Number(v) * 100);
export const dePesos = (c: number): number => c / 100;

function addMonthsUTC(d: Date, months: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

export function fechaCuota(primera: Date, periodicidad: Periodicidad, indice: number): Date {
  if (periodicidad === 'MENSUAL') return addMonthsUTC(primera, indice);
  const dias = periodicidad === 'SEMANAL' ? 7 : 15;
  return new Date(primera.getTime() + indice * dias * 86_400_000);
}

export interface CuotaPlan {
  numero: number;
  fechaVence: Date;
  montoCents: number;
}

export interface PlanInput {
  totalCents: number;
  engancheCents: number;
  numPagos: number;
  montoPagoCents: number;
  periodicidad: Periodicidad;
  fechaPrimerPago: Date;
}

/** Genera el calendario. La última cuota absorbe el residuo para que sume exacto. */
export function generarCuotas(p: PlanInput): CuotaPlan[] {
  const financiado = p.totalCents - p.engancheCents;
  if (financiado <= 0) throw new Error('El enganche debe ser menor al total de la venta');
  if (p.numPagos < 1) throw new Error('Debe haber al menos 1 pago');
  const ultima = financiado - p.montoPagoCents * (p.numPagos - 1);
  if (ultima <= 0) {
    throw new Error('El monto por pago es demasiado alto para el número de pagos');
  }
  return Array.from({ length: p.numPagos }, (_, i) => ({
    numero: i + 1,
    fechaVence: fechaCuota(p.fechaPrimerPago, p.periodicidad, i),
    montoCents: i === p.numPagos - 1 ? ultima : p.montoPagoCents,
  }));
}

export interface CuotaPendiente {
  id: string;
  montoCents: number;
  pagadoCents: number;
}

export interface Aplicacion {
  cuotaId: string;
  cents: number;
  nuevoPagadoCents: number;
  completa: boolean;
}

/** Reparte un pago entre las cuotas más antiguas primero. Cuotas deben venir ordenadas. */
export function aplicarPago(cuotas: CuotaPendiente[], pagoCents: number) {
  let resto = pagoCents;
  const aplicaciones: Aplicacion[] = [];
  for (const c of cuotas) {
    if (resto <= 0) break;
    const falta = c.montoCents - c.pagadoCents;
    if (falta <= 0) continue;
    const aplica = Math.min(falta, resto);
    aplicaciones.push({
      cuotaId: c.id,
      cents: aplica,
      nuevoPagadoCents: c.pagadoCents + aplica,
      completa: c.pagadoCents + aplica >= c.montoCents,
    });
    resto -= aplica;
  }
  return { aplicaciones, sobranteCents: resto };
}

export function saldoCents(cuotas: CuotaPendiente[]): number {
  return cuotas.reduce((s, c) => s + (c.montoCents - c.pagadoCents), 0);
}

export function estadoCuota(montoCents: number, pagadoCents: number): 'PENDIENTE' | 'PARCIAL' | 'PAGADA' {
  if (pagadoCents >= montoCents) return 'PAGADA';
  return pagadoCents > 0 ? 'PARCIAL' : 'PENDIENTE';
}

/** Días de atraso de una fecha de vencimiento respecto a hoy (0 si no ha vencido). */
export function diasAtraso(fechaVence: Date, hoy: Date = new Date()): number {
  const a = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
  const b = Date.UTC(fechaVence.getUTCFullYear(), fechaVence.getUTCMonth(), fechaVence.getUTCDate());
  return Math.max(0, Math.floor((a - b) / 86_400_000));
}

export function calcularComisionCents(baseCents: number, porcentaje: number): number {
  return Math.round((baseCents * porcentaje) / 100);
}

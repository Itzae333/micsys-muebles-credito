import { calcularComisionCents } from '@muebles/shared';
import { cents } from './dinero';

type Decimalish = Parameters<typeof cents>[0];
export interface ConfigComision {
  pct?: Decimalish | null;
  fija?: Decimalish | null;
}
export interface ReglaComision {
  esFijo: boolean;
  pct: number;
  fijoCents: number;
}

/**
 * Resuelve qué regla aplica: la del usuario (monto fijo > porcentaje) y, si no tiene,
 * la del negocio. Administradores sin regla propia no generan comisión.
 */
export function resolverRegla(usuario: ConfigComision, negocio: ConfigComision, esAdminRol: boolean): ReglaComision {
  if (usuario.fija != null) return { esFijo: true, pct: 0, fijoCents: cents(usuario.fija) };
  if (usuario.pct != null) return { esFijo: false, pct: Number(usuario.pct), fijoCents: 0 };
  if (esAdminRol) return { esFijo: false, pct: 0, fijoCents: 0 };
  if (negocio.fija != null) return { esFijo: true, pct: 0, fijoCents: cents(negocio.fija) };
  return { esFijo: false, pct: Number(negocio.pct ?? 0), fijoCents: 0 };
}

export const montoComisionCents = (r: ReglaComision, baseCents: number): number =>
  r.esFijo ? r.fijoCents : calcularComisionCents(baseCents, r.pct);

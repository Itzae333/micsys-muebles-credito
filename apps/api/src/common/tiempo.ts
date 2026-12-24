/** México Centro es UTC-6 todo el año (sin horario de verano desde 2022). */
const OFFSET_MX_MS = 6 * 3600 * 1000;

/** Medianoche UTC del día calendario actual en México. */
export function hoyMx(ahora: Date = new Date()): Date {
  const d = new Date(ahora.getTime() - OFFSET_MX_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function parseDia(s?: string): Date | undefined {
  if (!s) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return undefined;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}

export function sumarDias(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86_400_000);
}

export const isoDia = (d: Date) => d.toISOString().slice(0, 10);

/** Inicio (inclusive) y fin (exclusivo) en instantes reales para un rango de días MX. */
export function rangoMx(desde: Date, hastaInclusive: Date) {
  return {
    inicio: new Date(desde.getTime() + OFFSET_MX_MS),
    fin: new Date(sumarDias(hastaInclusive, 1).getTime() + OFFSET_MX_MS),
  };
}

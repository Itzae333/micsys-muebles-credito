import { describe, expect, it } from 'vitest';
import { hoyMx, parseDia, rangoMx } from './tiempo';

describe('tiempo (México UTC-6)', () => {
  it('a las 03:00 UTC todavía es el día anterior en México', () => {
    expect(hoyMx(new Date('2026-03-10T03:00:00Z')).toISOString()).toBe('2026-03-09T00:00:00.000Z');
  });
  it('a las 07:00 UTC ya es el mismo día en México', () => {
    expect(hoyMx(new Date('2026-03-10T07:00:00Z')).toISOString()).toBe('2026-03-10T00:00:00.000Z');
  });
  it('parseDia valida formato', () => {
    expect(parseDia('2026-02-30')).toBeDefined();
    expect(parseDia('hoy')).toBeUndefined();
    expect(parseDia(undefined)).toBeUndefined();
  });
  it('rangoMx cubre el día completo en hora de México', () => {
    const d = parseDia('2026-03-10')!;
    const { inicio, fin } = rangoMx(d, d);
    expect(inicio.toISOString()).toBe('2026-03-10T06:00:00.000Z');
    expect(fin.toISOString()).toBe('2026-03-11T06:00:00.000Z');
  });
});

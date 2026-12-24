import { describe, expect, it } from 'vitest';
import {
  aplicarPago,
  calcularComisionCents,
  diasAtraso,
  estadoCuota,
  fechaCuota,
  generarCuotas,
} from './credito';

const base = {
  totalCents: 400000,
  engancheCents: 0,
  numPagos: 40,
  montoPagoCents: 10000,
  periodicidad: 'SEMANAL' as const,
  fechaPrimerPago: new Date('2026-01-05T00:00:00Z'),
};

describe('generarCuotas', () => {
  it('genera 40 pagos semanales de $100 que suman $4,000', () => {
    const c = generarCuotas(base);
    expect(c).toHaveLength(40);
    expect(c.reduce((s, x) => s + x.montoCents, 0)).toBe(400000);
    expect(c[1].fechaVence.toISOString()).toBe('2026-01-12T00:00:00.000Z');
  });
  it('la última cuota absorbe el residuo', () => {
    const c = generarCuotas({ ...base, totalCents: 100500, numPagos: 10, montoPagoCents: 10000 });
    expect(c[9].montoCents).toBe(10500);
    expect(c.reduce((s, x) => s + x.montoCents, 0)).toBe(100500);
  });
  it('descuenta el enganche', () => {
    const c = generarCuotas({ ...base, engancheCents: 100000, numPagos: 30 });
    expect(c.reduce((s, x) => s + x.montoCents, 0)).toBe(300000);
  });
  it('rechaza monto por pago demasiado alto', () => {
    expect(() => generarCuotas({ ...base, numPagos: 50 })).toThrow();
  });
  it('rechaza enganche >= total', () => {
    expect(() => generarCuotas({ ...base, engancheCents: 400000 })).toThrow();
  });
});

describe('fechaCuota', () => {
  it('mensual respeta fin de mes', () => {
    const d = fechaCuota(new Date('2026-01-31T00:00:00Z'), 'MENSUAL', 1);
    expect(d.toISOString().slice(0, 10)).toBe('2026-02-28');
  });
  it('quincenal suma 15 días', () => {
    const d = fechaCuota(new Date('2026-01-01T00:00:00Z'), 'QUINCENAL', 2);
    expect(d.toISOString().slice(0, 10)).toBe('2026-01-31');
  });
});

describe('aplicarPago', () => {
  const cuotas = [
    { id: 'a', montoCents: 10000, pagadoCents: 4000 },
    { id: 'b', montoCents: 10000, pagadoCents: 0 },
    { id: 'c', montoCents: 10000, pagadoCents: 0 },
  ];
  it('liquida la más antigua y abona a la siguiente', () => {
    const r = aplicarPago(cuotas, 16000);
    expect(r.aplicaciones).toEqual([
      { cuotaId: 'a', cents: 6000, nuevoPagadoCents: 10000, completa: true },
      { cuotaId: 'b', cents: 10000, nuevoPagadoCents: 10000, completa: true },
    ]);
    expect(r.sobranteCents).toBe(0);
  });
  it('reporta sobrante cuando paga de más', () => {
    expect(aplicarPago(cuotas, 30000).sobranteCents).toBe(4000);
  });
});

describe('utilidades', () => {
  it('estadoCuota', () => {
    expect(estadoCuota(100, 0)).toBe('PENDIENTE');
    expect(estadoCuota(100, 50)).toBe('PARCIAL');
    expect(estadoCuota(100, 100)).toBe('PAGADA');
  });
  it('diasAtraso', () => {
    expect(diasAtraso(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-11T15:00:00Z'))).toBe(10);
    expect(diasAtraso(new Date('2026-02-01T00:00:00Z'), new Date('2026-01-11T00:00:00Z'))).toBe(0);
  });
  it('comisión', () => {
    expect(calcularComisionCents(400000, 3)).toBe(12000);
  });
});

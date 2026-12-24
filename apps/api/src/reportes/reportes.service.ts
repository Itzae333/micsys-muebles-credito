import { Injectable } from '@nestjs/common';
import { diasAtraso } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { cents } from '../common/dinero';
import { hoyMx, isoDia, rangoMx, sumarDias } from '../common/tiempo';
import { PrismaService } from '../prisma/prisma.service';

const pesos = (c: number) => c / 100;

@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cuotas con saldo de ventas activas. */
  private cuotasAbiertas(negocioId: string) {
    return this.prisma.cuota.findMany({
      where: { venta: { negocioId, estado: 'ACTIVA' }, estado: { not: 'PAGADA' } },
      include: {
        venta: {
          select: {
            id: true,
            folio: true,
            saldo: true,
            cliente: { select: { id: true, nombre: true, telefono: true, domicilio: true } },
            cobrador: { select: { id: true, nombre: true } },
            vendedor: { select: { id: true, nombre: true } },
          },
        },
      },
    });
  }

  async dashboard(u: AuthUser, desde: Date, hasta: Date) {
    const negocioId = u.negocioId;
    const hoy = hoyMx();
    const { inicio, fin } = rangoMx(desde, hasta);
    const noCanceladas = { estado: { in: ['ACTIVA', 'LIQUIDADA', 'RECUPERADA'] as Array<'ACTIVA' | 'LIQUIDADA' | 'RECUPERADA'> } };

    const [ventas, abonos, esperado, carteraAgg, cuotas, porRendir, comisionesPend, vendedores, usuarios] = await Promise.all([
      this.prisma.venta.findMany({
        where: { negocioId, ...noCanceladas, fecha: { gte: inicio, lt: fin } },
        select: { vendedorId: true, total: true, costoTotal: true },
      }),
      this.prisma.abono.findMany({
        where: { negocioId, anulado: false, fecha: { gte: inicio, lt: fin } },
        select: { fecha: true, monto: true, tipo: true, cobradoPorId: true },
      }),
      this.prisma.cuota.aggregate({
        where: { venta: { negocioId, ...noCanceladas }, fechaVence: { gte: desde, lte: hasta } },
        _sum: { monto: true },
      }),
      this.prisma.venta.aggregate({ where: { negocioId, estado: 'ACTIVA' }, _sum: { saldo: true }, _count: true }),
      this.cuotasAbiertas(negocioId),
      this.prisma.abono.aggregate({ where: { negocioId, anulado: false, rendicionId: null }, _sum: { monto: true } }),
      this.prisma.comision.aggregate({ where: { negocioId, estado: 'PENDIENTE' }, _sum: { monto: true } }),
      this.prisma.venta.groupBy({ by: ['vendedorId'], where: { negocioId, ...noCanceladas, fecha: { gte: inicio, lt: fin } }, _count: true, _sum: { total: true } }),
      this.prisma.usuario.findMany({ where: { negocioId }, select: { id: true, nombre: true } }),
    ]);
    const nombre = new Map(usuarios.map((x) => [x.id, x.nombre]));

    const totalVendido = ventas.reduce((s, v) => s + cents(v.total), 0);
    const costo = ventas.reduce((s, v) => s + cents(v.costoTotal), 0);

    const cobrado = abonos.reduce((s, a) => s + cents(a.monto), 0);
    const cobradoEnganches = abonos.filter((a) => a.tipo === 'ENGANCHE').reduce((s, a) => s + cents(a.monto), 0);

    // Serie diaria de cobranza (día calendario en México).
    const serie = new Map<string, number>();
    for (let d = desde; d <= hasta && serie.size < 62; d = sumarDias(d, 1)) serie.set(isoDia(d), 0);
    for (const a of abonos) {
      const dia = isoDia(hoyMx(a.fecha));
      if (serie.has(dia)) serie.set(dia, (serie.get(dia) ?? 0) + cents(a.monto));
    }

    let vencido = 0;
    const clientesVencidos = new Set<string>();
    for (const c of cuotas) {
      if (diasAtraso(c.fechaVence, hoy) > 0) {
        vencido += cents(c.monto) - cents(c.montoPagado);
        clientesVencidos.add(c.venta.cliente.id);
      }
    }

    const porCobrador = new Map<string, { total: number; n: number }>();
    for (const a of abonos.filter((x) => x.tipo === 'ABONO')) {
      const r = porCobrador.get(a.cobradoPorId) ?? { total: 0, n: 0 };
      r.total += cents(a.monto);
      r.n += 1;
      porCobrador.set(a.cobradoPorId, r);
    }

    return {
      periodo: { desde, hasta },
      ventas: {
        cantidad: ventas.length,
        total: pesos(totalVendido),
        costo: pesos(costo),
        /** Margen bruto de lo vendido (precio crédito − costo), no es utilidad cobrada. */
        margenBruto: pesos(totalVendido - costo),
      },
      cobranza: {
        cobrado: pesos(cobrado),
        enganches: pesos(cobradoEnganches),
        abonos: pesos(cobrado - cobradoEnganches),
        esperado: pesos(cents(esperado._sum.monto)),
        porRendir: pesos(cents(porRendir._sum.monto)),
      },
      cartera: {
        saldoPorCobrar: pesos(cents(carteraAgg._sum.saldo)),
        cuentasActivas: carteraAgg._count,
        vencido: pesos(vencido),
        clientesConAtraso: clientesVencidos.size,
      },
      comisionesPendientes: pesos(cents(comisionesPend._sum.monto)),
      rankingVendedores: vendedores
        .map((v) => ({ usuarioId: v.vendedorId, nombre: nombre.get(v.vendedorId) ?? '—', ventas: v._count, total: Number(v._sum.total ?? 0) }))
        .sort((a, b) => b.total - a.total),
      rankingCobradores: [...porCobrador.entries()]
        .map(([id, r]) => ({ usuarioId: id, nombre: nombre.get(id) ?? '—', abonos: r.n, total: pesos(r.total) }))
        .sort((a, b) => b.total - a.total),
      serieCobranza: [...serie.entries()].map(([dia, c]) => ({ dia, total: pesos(c) })),
    };
  }

  /** Cartera vencida por cuenta, con antigüedad de saldos. */
  async cartera(u: AuthUser) {
    const hoy = hoyMx();
    const cuotas = await this.cuotasAbiertas(u.negocioId);
    const cuentas = new Map<
      string,
      { ventaId: string; folio: number; cliente: { id: string; nombre: string; telefono: string | null; domicilio: string }; cobrador: string | null; vendedor: string; saldo: number; vencidoC: number; diasAtraso: number; cuotasVencidas: number }
    >();
    const buckets = { '1-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };

    for (const c of cuotas) {
      const dias = diasAtraso(c.fechaVence, hoy);
      if (dias <= 0) continue;
      const falta = cents(c.monto) - cents(c.montoPagado);
      const v = c.venta;
      const r = cuentas.get(v.id) ?? {
        ventaId: v.id,
        folio: v.folio,
        cliente: v.cliente,
        cobrador: v.cobrador?.nombre ?? null,
        vendedor: v.vendedor.nombre,
        saldo: Number(v.saldo),
        vencidoC: 0,
        diasAtraso: 0,
        cuotasVencidas: 0,
      };
      r.vencidoC += falta;
      r.diasAtraso = Math.max(r.diasAtraso, dias);
      r.cuotasVencidas += 1;
      cuentas.set(v.id, r);
      const k = dias <= 7 ? '1-7' : dias <= 30 ? '8-30' : dias <= 60 ? '31-60' : '60+';
      buckets[k] += falta;
    }

    const lista = [...cuentas.values()]
      .map(({ vencidoC, ...r }) => ({ ...r, vencido: pesos(vencidoC) }))
      .sort((a, b) => b.diasAtraso - a.diasAtraso || b.vencido - a.vencido);
    return {
      total: lista.reduce((s, x) => s + x.vencido, 0),
      antiguedad: Object.entries(buckets).map(([rango, c]) => ({ rango, monto: pesos(c) })),
      cuentas: lista,
    };
  }

  /** Detalle de lo cobrado por persona: a quién cobró y cuánto (para auditar cobradores). */
  async cobradoPorPersona(u: AuthUser, desde: Date, hasta: Date) {
    const { inicio, fin } = rangoMx(desde, hasta);
    const abonos = await this.prisma.abono.findMany({
      where: { negocioId: u.negocioId, anulado: false, fecha: { gte: inicio, lt: fin } },
      include: {
        cobradoPor: { select: { id: true, nombre: true } },
        venta: { select: { folio: true, cliente: { select: { nombre: true } } } },
      },
      orderBy: { fecha: 'desc' },
    });
    const grupos = new Map<string, { usuario: { id: string; nombre: string }; totalC: number; sinRendirC: number; abonos: typeof abonos }>();
    for (const a of abonos) {
      const g = grupos.get(a.cobradoPorId) ?? { usuario: a.cobradoPor, totalC: 0, sinRendirC: 0, abonos: [] };
      g.totalC += cents(a.monto);
      if (!a.rendicionId) g.sinRendirC += cents(a.monto);
      g.abonos.push(a);
      grupos.set(a.cobradoPorId, g);
    }
    return [...grupos.values()]
      .map(({ totalC, sinRendirC, ...g }) => ({ ...g, total: pesos(totalC), sinRendir: pesos(sinRendirC) }))
      .sort((a, b) => b.total - a.total);
  }
}

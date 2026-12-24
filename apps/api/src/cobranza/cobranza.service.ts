import { Injectable } from '@nestjs/common';
import { diasAtraso, esAdmin } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { cents } from '../common/dinero';
import { hoyMx, rangoMx, sumarDias } from '../common/tiempo';
import { PrismaService } from '../prisma/prisma.service';

export type EstadoCobro = 'VENCIDA' | 'HOY' | 'AL_CORRIENTE';

@Injectable()
export class CobranzaService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cuentas por cobrar con su situación al día indicado. Un cobrador ve solo las suyas. */
  async ruta(u: AuthUser, f: { cobradorId?: string; rutaId?: string; fecha?: Date }) {
    const hoy = f.fecha ?? hoyMx();
    const cobradorId = esAdmin(u.rol) ? f.cobradorId : u.id;
    const ventas = await this.prisma.venta.findMany({
      where: {
        negocioId: u.negocioId,
        estado: 'ACTIVA',
        ...(cobradorId ? { cobradorId } : {}),
        ...(f.rutaId ? { rutaId: f.rutaId } : {}),
      },
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true, domicilio: true, referenciaDomicilio: true, lat: true, lng: true } },
        ruta: { select: { id: true, nombre: true } },
        cobrador: { select: { id: true, nombre: true } },
        cuotas: { where: { estado: { not: 'PAGADA' } }, orderBy: { numero: 'asc' } },
        abonos: { where: { anulado: false, tipo: 'ABONO' }, orderBy: { fecha: 'desc' }, take: 1, select: { fecha: true, monto: true } },
      },
    });

    const filas = ventas.map((v) => {
      let vencido = 0;
      let deHoy = 0;
      let maxAtraso = 0;
      for (const c of v.cuotas) {
        const falta = cents(c.monto) - cents(c.montoPagado);
        const dias = diasAtraso(c.fechaVence, hoy);
        if (dias > 0) {
          vencido += falta;
          maxAtraso = Math.max(maxAtraso, dias);
        } else if (c.fechaVence.getTime() === hoy.getTime()) {
          deHoy += falta;
        }
      }
      const estado: EstadoCobro = vencido > 0 ? 'VENCIDA' : deHoy > 0 ? 'HOY' : 'AL_CORRIENTE';
      const proxima = v.cuotas[0];
      return {
        ventaId: v.id,
        folio: v.folio,
        cliente: v.cliente,
        ruta: v.ruta,
        cobrador: v.cobrador,
        saldo: Number(v.saldo),
        montoPago: Number(v.montoPago),
        periodicidad: v.periodicidad,
        estado,
        vencido: vencido / 100,
        deHoy: deHoy / 100,
        /** Lo que conviene pedir hoy: lo atrasado + lo de hoy. */
        sugerido: (vencido + deHoy) / 100,
        diasAtraso: maxAtraso,
        cuotasVencidas: v.cuotas.filter((c) => diasAtraso(c.fechaVence, hoy) > 0).length,
        proximoVencimiento: proxima?.fechaVence ?? null,
        ultimoAbono: v.abonos[0] ? { fecha: v.abonos[0].fecha, monto: Number(v.abonos[0].monto) } : null,
      };
    });

    const orden: Record<EstadoCobro, number> = { VENCIDA: 0, HOY: 1, AL_CORRIENTE: 2 };
    filas.sort((a, b) => orden[a.estado] - orden[b.estado] || b.diasAtraso - a.diasAtraso);

    return {
      fecha: hoy,
      cuentas: filas,
      resumen: {
        cuentas: filas.length,
        vencidas: filas.filter((x) => x.estado === 'VENCIDA').length,
        hoy: filas.filter((x) => x.estado === 'HOY').length,
        montoVencido: filas.reduce((s, x) => s + x.vencido, 0),
        montoHoy: filas.reduce((s, x) => s + x.deHoy, 0),
      },
    };
  }

  /** Resumen del día del usuario: cobrado hoy y lo que falta por rendir. */
  async miDia(u: AuthUser) {
    const hoy = hoyMx();
    const { inicio, fin } = rangoMx(hoy, hoy);
    const base = { negocioId: u.negocioId, cobradoPorId: u.id, anulado: false };
    const [hoyAgg, pendienteAgg] = await Promise.all([
      this.prisma.abono.aggregate({ where: { ...base, fecha: { gte: inicio, lt: fin } }, _sum: { monto: true }, _count: true }),
      this.prisma.abono.aggregate({ where: { ...base, rendicionId: null }, _sum: { monto: true }, _count: true }),
    ]);
    return {
      cobradoHoy: Number(hoyAgg._sum.monto ?? 0),
      abonosHoy: hoyAgg._count,
      pendienteRendir: Number(pendienteAgg._sum.monto ?? 0),
      abonosPendientesRendir: pendienteAgg._count,
      semana: sumarDias(hoy, -6),
    };
  }
}

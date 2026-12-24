import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { aCentavos, esAdmin } from '@muebles/shared';
import type { CrearRendicionInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { cents, dec } from '../common/dinero';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RendicionesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Dinero cobrado que aún no se ha entregado, por persona. */
  async pendientes(u: AuthUser) {
    const abonos = await this.prisma.abono.findMany({
      where: { negocioId: u.negocioId, rendicionId: null, anulado: false, ...(esAdmin(u.rol) ? {} : { cobradoPorId: u.id }) },
      include: { cobradoPor: { select: { id: true, nombre: true } } },
      orderBy: { fecha: 'asc' },
    });
    const porUsuario = new Map<string, { cobrador: { id: string; nombre: string }; totalCents: number; abonos: number; enganches: number; desde: Date }>();
    for (const a of abonos) {
      const g = porUsuario.get(a.cobradoPorId) ?? { cobrador: a.cobradoPor, totalCents: 0, abonos: 0, enganches: 0, desde: a.fecha };
      g.totalCents += cents(a.monto);
      g.abonos += 1;
      if (a.tipo === 'ENGANCHE') g.enganches += 1;
      porUsuario.set(a.cobradoPorId, g);
    }
    // Gastos aprobados que aún no entran a un corte se descuentan de lo que debe entregar.
    const gastos = await this.prisma.gasto.findMany({
      where: {
        negocioId: u.negocioId,
        rendicionId: null,
        estado: { in: ['APROBADO', 'PENDIENTE'] },
        ...(esAdmin(u.rol) ? {} : { usuarioId: u.id }),
      },
      select: { usuarioId: true, monto: true, estado: true },
    });
    const gastoPorUsuario = new Map<string, { aprobado: number; pendiente: number }>();
    for (const g of gastos) {
      const x = gastoPorUsuario.get(g.usuarioId) ?? { aprobado: 0, pendiente: 0 };
      if (g.estado === 'APROBADO') x.aprobado += cents(g.monto);
      else x.pendiente += cents(g.monto);
      gastoPorUsuario.set(g.usuarioId, x);
    }
    return [...porUsuario.entries()].map(([id, g]) => {
      const gs = gastoPorUsuario.get(id) ?? { aprobado: 0, pendiente: 0 };
      return {
        cobrador: g.cobrador,
        /** Cobrado según el sistema. */
        total: g.totalCents / 100,
        gastos: gs.aprobado / 100,
        gastosPendientes: gs.pendiente / 100,
        /** Lo que debe entregar: cobrado menos gastos aprobados. */
        aEntregar: (g.totalCents - gs.aprobado) / 100,
        abonos: g.abonos,
        enganches: g.enganches,
        desde: g.desde,
      };
    });
  }

  /** Corte: el administrador recibe el dinero del cobrador y se compara contra lo registrado. */
  async crear(u: AuthUser, input: CrearRendicionInput) {
    const cobrador = await this.prisma.usuario.findFirst({ where: { id: input.cobradorId, negocioId: u.negocioId } });
    if (!cobrador) throw new NotFoundException('Usuario no encontrado');

    return this.prisma.$transaction(async (tx) => {
      const abonos = await tx.abono.findMany({
        where: { negocioId: u.negocioId, cobradoPorId: cobrador.id, rendicionId: null, anulado: false },
        select: { id: true, monto: true },
      });
      if (abonos.length === 0) throw new BadRequestException('No hay cobros pendientes de rendir para este usuario');
      const registrado = abonos.reduce((s, a) => s + cents(a.monto), 0);
      const gastos = await tx.gasto.findMany({
        where: { negocioId: u.negocioId, usuarioId: cobrador.id, rendicionId: null, estado: 'APROBADO' },
        select: { id: true, monto: true },
      });
      const gastosCents = gastos.reduce((s, g) => s + cents(g.monto), 0);
      const esperado = registrado - gastosCents;
      const entregado = aCentavos(input.montoEntregado);
      const r = await tx.rendicion.create({
        data: {
          negocioId: u.negocioId,
          cobradorId: cobrador.id,
          recibidaPorId: u.id,
          montoRegistrado: dec(registrado),
          montoEntregado: dec(entregado),
          gastos: dec(gastosCents),
          diferencia: dec(entregado - esperado),
          nota: input.nota,
        },
      });
      await tx.abono.updateMany({ where: { id: { in: abonos.map((a) => a.id) } }, data: { rendicionId: r.id } });
      if (gastos.length) await tx.gasto.updateMany({ where: { id: { in: gastos.map((g) => g.id) } }, data: { rendicionId: r.id } });
      return { ...r, abonos: abonos.length };
    });
  }

  listar(u: AuthUser, f: { cobradorId?: string } = {}) {
    return this.prisma.rendicion.findMany({
      where: {
        negocioId: u.negocioId,
        ...(esAdmin(u.rol) ? (f.cobradorId ? { cobradorId: f.cobradorId } : {}) : { cobradorId: u.id }),
      },
      include: {
        cobrador: { select: { id: true, nombre: true } },
        recibidaPor: { select: { id: true, nombre: true } },
        _count: { select: { abonos: true } },
      },
      orderBy: { fecha: 'desc' },
      take: 200,
    });
  }

  async detalle(u: AuthUser, id: string) {
    const r = await this.prisma.rendicion.findFirst({
      where: { id, negocioId: u.negocioId, ...(esAdmin(u.rol) ? {} : { cobradorId: u.id }) },
      include: {
        cobrador: { select: { id: true, nombre: true } },
        recibidaPor: { select: { id: true, nombre: true } },
        gastosAplicados: { orderBy: { fecha: 'asc' } },
        abonos: {
          orderBy: { fecha: 'asc' },
          include: { venta: { select: { folio: true, cliente: { select: { nombre: true } } } } },
        },
      },
    });
    if (!r) throw new NotFoundException('Rendición no encontrada');
    return r;
  }
}

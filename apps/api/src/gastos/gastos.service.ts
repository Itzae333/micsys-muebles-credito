import { BadRequestException, Injectable } from '@nestjs/common';
import { esAdmin } from '@muebles/shared';
import type { CrearGastoInput, RevisarGastoInput } from '@muebles/shared';
import type { Prisma } from '@muebles/database';
import type { AuthUser } from '../common/auth-user';
import { cents, dec } from '../common/dinero';
import { rangoMx } from '../common/tiempo';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GastosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(u: AuthUser, f: { estado?: string; usuarioId?: string; desde?: Date; hasta?: Date }) {
    const where: Prisma.GastoWhereInput = {
      negocioId: u.negocioId,
      ...(esAdmin(u.rol) ? (f.usuarioId ? { usuarioId: f.usuarioId } : {}) : { usuarioId: u.id }),
      ...(f.estado ? { estado: f.estado as never } : {}),
      ...(f.desde && f.hasta ? { fecha: { gte: rangoMx(f.desde, f.hasta).inicio, lt: rangoMx(f.desde, f.hasta).fin } } : {}),
    };
    const items = await this.prisma.gasto.findMany({
      where,
      include: { usuario: { select: { id: true, nombre: true } }, revisadoPor: { select: { nombre: true } } },
      orderBy: { fecha: 'desc' },
      take: 300,
    });
    // Resumen por persona (solo lo que no fue rechazado).
    const porPersona = new Map<string, { usuarioId: string; nombre: string; aprobado: number; pendiente: number }>();
    for (const g of items) {
      if (g.estado === 'RECHAZADO') continue;
      const r = porPersona.get(g.usuarioId) ?? { usuarioId: g.usuarioId, nombre: g.usuario.nombre, aprobado: 0, pendiente: 0 };
      if (g.estado === 'APROBADO') r.aprobado += cents(g.monto);
      else r.pendiente += cents(g.monto);
      porPersona.set(g.usuarioId, r);
    }
    return {
      items,
      resumen: [...porPersona.values()].map((r) => ({ ...r, aprobado: r.aprobado / 100, pendiente: r.pendiente / 100 })),
    };
  }

  /** Lo que registra el dueño o un administrador se aprueba solo. */
  crear(u: AuthUser, input: CrearGastoInput) {
    const ahora = new Date();
    const fecha = input.fecha && input.fecha <= ahora ? input.fecha : ahora;
    const auto = esAdmin(u.rol);
    return this.prisma.gasto.create({
      data: {
        negocioId: u.negocioId,
        usuarioId: u.id,
        categoria: input.categoria,
        monto: dec(Math.round(input.monto * 100)),
        nota: input.nota,
        fecha,
        ...(auto ? { estado: 'APROBADO', revisadoPorId: u.id, revisadoEn: ahora } : {}),
      },
    });
  }

  async revisar(u: AuthUser, id: string, input: RevisarGastoInput) {
    if (!input.aprobar && !input.motivo?.trim()) throw new BadRequestException('Indica el motivo del rechazo');
    const r = await this.prisma.gasto.updateMany({
      where: { id, negocioId: u.negocioId, estado: 'PENDIENTE' },
      data: {
        estado: input.aprobar ? 'APROBADO' : 'RECHAZADO',
        revisadoPorId: u.id,
        revisadoEn: new Date(),
        motivoRechazo: input.aprobar ? null : input.motivo,
      },
    });
    if (r.count === 0) throw new BadRequestException('El gasto no existe o ya fue revisado');
    return { ok: true };
  }

  async eliminar(u: AuthUser, id: string) {
    const r = await this.prisma.gasto.deleteMany({
      where: {
        id,
        negocioId: u.negocioId,
        rendicionId: null,
        ...(esAdmin(u.rol) ? {} : { usuarioId: u.id, estado: 'PENDIENTE' }),
      },
    });
    if (r.count === 0) throw new BadRequestException('No se puede eliminar: no existe, ya fue revisado o ya entró en un corte');
    return { ok: true };
  }
}

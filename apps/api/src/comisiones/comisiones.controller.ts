import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { esAdmin, pagarComisionesSchema } from '@muebles/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { cents } from '../common/dinero';
import { parseDia, rangoMx } from '../common/tiempo';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('comisiones')
export class ComisionesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar(
    @CurrentUser() u: AuthUser,
    @Query('usuarioId') usuarioId?: string,
    @Query('estado') estado?: string,
    @Query('tipo') tipo?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    const d = parseDia(desde);
    const h = parseDia(hasta);
    const rango = d || h ? rangoMx(d ?? new Date(0), h ?? new Date(Date.UTC(2100, 0, 1))) : undefined;
    const items = await this.prisma.comision.findMany({
      where: {
        negocioId: u.negocioId,
        ...(esAdmin(u.rol) ? (usuarioId ? { usuarioId } : {}) : { usuarioId: u.id }),
        ...(estado ? { estado: estado as never } : {}),
        ...(tipo ? { tipo: tipo as never } : {}),
        ...(rango ? { creadoEn: { gte: rango.inicio, lt: rango.fin } } : {}),
      },
      include: {
        usuario: { select: { id: true, nombre: true } },
        venta: { select: { folio: true, cliente: { select: { nombre: true } } } },
        abono: { select: { folioRecibo: true } },
      },
      orderBy: { creadoEn: 'desc' },
      take: 1000,
    });

    // Totales por persona (excluye canceladas).
    const resumen = new Map<string, { usuarioId: string; nombre: string; pendiente: number; pagada: number }>();
    for (const c of items) {
      if (c.estado === 'CANCELADA') continue;
      const r = resumen.get(c.usuarioId) ?? { usuarioId: c.usuarioId, nombre: c.usuario.nombre, pendiente: 0, pagada: 0 };
      if (c.estado === 'PENDIENTE') r.pendiente += cents(c.monto);
      else r.pagada += cents(c.monto);
      resumen.set(c.usuarioId, r);
    }
    return {
      items,
      resumen: [...resumen.values()].map((r) => ({ ...r, pendiente: r.pendiente / 100, pagada: r.pagada / 100 })),
    };
  }

  @Roles('DUENO', 'ADMIN')
  @Post('pagar')
  async pagar(@CurrentUser() u: AuthUser, @Body(new ZodPipe(pagarComisionesSchema)) b: z.infer<typeof pagarComisionesSchema>) {
    const r = await this.prisma.comision.updateMany({
      where: { id: { in: b.ids }, negocioId: u.negocioId, estado: 'PENDIENTE' },
      data: { estado: 'PAGADA', pagadaEn: new Date() },
    });
    return { pagadas: r.count };
  }
}

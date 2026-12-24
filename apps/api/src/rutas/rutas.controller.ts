import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { actualizarRutaSchema, puedeCobrar, rutaSchema } from '@muebles/shared';
import type { Rol, RutaInput } from '@muebles/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('rutas')
export class RutasController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  listar(@CurrentUser() u: AuthUser) {
    return this.prisma.ruta.findMany({
      where: { negocioId: u.negocioId },
      include: { cobrador: { select: { id: true, nombre: true } }, _count: { select: { ventas: { where: { estado: 'ACTIVA' } } } } },
      orderBy: { nombre: 'asc' },
    });
  }

  private async validarCobrador(negocioId: string, cobradorId?: string | null) {
    if (!cobradorId) return;
    const c = await this.prisma.usuario.findFirst({ where: { id: cobradorId, negocioId, activo: true } });
    if (!c || !puedeCobrar(c.rol as Rol)) throw new BadRequestException('El cobrador no es válido');
  }

  @Roles('DUENO', 'ADMIN')
  @Post()
  async crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(rutaSchema)) b: RutaInput) {
    await this.validarCobrador(u.negocioId, b.cobradorId);
    return this.prisma.ruta.create({ data: { ...b, negocioId: u.negocioId } });
  }

  @Roles('DUENO', 'ADMIN')
  @Patch(':id')
  async actualizar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(actualizarRutaSchema)) b: z.infer<typeof actualizarRutaSchema>,
  ) {
    const r = await this.prisma.ruta.findFirst({ where: { id, negocioId: u.negocioId } });
    if (!r) throw new NotFoundException('Ruta no encontrada');
    await this.validarCobrador(u.negocioId, b.cobradorId);
    return this.prisma.ruta.update({ where: { id }, data: b });
  }
}

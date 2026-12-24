import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { actualizarClienteSchema, clienteSchema } from '@muebles/shared';
import type { ClienteInput } from '@muebles/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { MembresiaService } from '../membresia/membresia.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('clientes')
export class ClientesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membresia: MembresiaService,
  ) {}

  @Get()
  listar(@CurrentUser() u: AuthUser, @Query('q') q?: string) {
    return this.prisma.cliente.findMany({
      where: {
        negocioId: u.negocioId,
        ...(q
          ? {
              OR: [
                { nombre: { contains: q, mode: 'insensitive' } },
                { telefono: { contains: q } },
                { domicilio: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { nombre: 'asc' },
      take: 200,
    });
  }

  @Get(':id')
  async uno(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const c = await this.prisma.cliente.findFirst({
      where: { id, negocioId: u.negocioId },
      include: {
        ventas: {
          orderBy: { fecha: 'desc' },
          select: { id: true, folio: true, fecha: true, total: true, saldo: true, estado: true },
        },
      },
    });
    if (!c) throw new NotFoundException('Cliente no encontrado');
    return c;
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR')
  @Post()
  async crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(clienteSchema)) b: ClienteInput) {
    await this.membresia.assertLimite(u.negocioId, 'clientes');
    return this.prisma.cliente.create({ data: { ...b, negocioId: u.negocioId } });
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR')
  @Patch(':id')
  async actualizar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(actualizarClienteSchema)) b: z.infer<typeof actualizarClienteSchema>,
  ) {
    const c = await this.prisma.cliente.findFirst({ where: { id, negocioId: u.negocioId } });
    if (!c) throw new NotFoundException('Cliente no encontrado');
    return this.prisma.cliente.update({ where: { id }, data: b });
  }
}

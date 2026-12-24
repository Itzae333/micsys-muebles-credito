import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { actualizarProductoSchema, productoSchema } from '@muebles/shared';
import type { ProductoInput } from '@muebles/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('productos')
export class ProductosController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  listar(@CurrentUser() u: AuthUser, @Query('q') q?: string, @Query('todos') todos?: string) {
    return this.prisma.producto.findMany({
      where: {
        negocioId: u.negocioId,
        ...(todos === '1' ? {} : { activo: true }),
        ...(q ? { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { sku: { contains: q, mode: 'insensitive' } }] } : {}),
      },
      orderBy: { nombre: 'asc' },
    });
  }

  @Roles('DUENO', 'ADMIN')
  @Post()
  crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(productoSchema)) b: ProductoInput) {
    return this.prisma.producto.create({ data: { ...b, negocioId: u.negocioId } });
  }

  @Roles('DUENO', 'ADMIN')
  @Patch(':id')
  async actualizar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(actualizarProductoSchema)) b: z.infer<typeof actualizarProductoSchema>,
  ) {
    const p = await this.prisma.producto.findFirst({ where: { id, negocioId: u.negocioId } });
    if (!p) throw new NotFoundException('Producto no encontrado');
    return this.prisma.producto.update({ where: { id }, data: b });
  }
}

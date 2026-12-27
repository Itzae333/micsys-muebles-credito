import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { actualizarProductoSchema, productoSchema } from '@muebles/shared';
import type { ProductoInput } from '@muebles/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { moverStock } from '../inventario/movimientos';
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
    return this.prisma.$transaction(async (tx) => {
      // El stock inicial entra por la bitácora, como cualquier otra entrada.
      const p = await tx.producto.create({ data: { ...b, stock: 0, negocioId: u.negocioId } });
      if (b.stock > 0) await moverStock(tx, { negocioId: u.negocioId, productoId: p.id, delta: b.stock, tipo: 'ENTRADA', usuarioId: u.id, costo: b.costo, nota: 'Inventario inicial' });
      return tx.producto.findUniqueOrThrow({ where: { id: p.id } });
    });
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
    // Cambiar existencias a mano queda como un ajuste en la bitácora (para entradas usa Inventario).
    const { stock, ...resto } = b;
    return this.prisma.$transaction(async (tx) => {
      if (stock !== undefined && stock !== p.stock) {
        await moverStock(tx, { negocioId: u.negocioId, productoId: id, delta: stock - p.stock, tipo: 'AJUSTE', usuarioId: u.id, nota: 'Edición manual del producto' });
      }
      return tx.producto.update({ where: { id }, data: resto });
    });
  }
}

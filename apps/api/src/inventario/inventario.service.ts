import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AjusteInventarioInput, CrearCompraInput, EntradaDirectaInput, RecibirCompraInput } from '@muebles/shared';
import type { Prisma } from '@muebles/database';
import type { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { moverStock } from './movimientos';

type Tx = Prisma.TransactionClient;

const incluirCompra = {
  items: { include: { producto: { select: { id: true, nombre: true, sku: true, stock: true, costo: true } } }, orderBy: { producto: { nombre: 'asc' } } },
  creadaPor: { select: { id: true, nombre: true } },
  recibidaPor: { select: { id: true, nombre: true } },
} satisfies Prisma.CompraInclude;

/** Suma cantidades de renglones repetidos del mismo producto. */
function agrupar<T extends { productoId: string }>(items: T[], cant: (i: T) => number) {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.productoId, (m.get(i.productoId) ?? 0) + cant(i));
  return m;
}

@Injectable()
export class InventarioService {
  constructor(private readonly prisma: PrismaService) {}

  private async validarProductos(tx: Tx | PrismaService, negocioId: string, ids: string[]) {
    const n = await tx.producto.count({ where: { negocioId, id: { in: ids } } });
    if (n !== new Set(ids).size) throw new BadRequestException('Algún producto no existe en tu catálogo');
  }

  /** Productos con pocas existencias, con una cantidad sugerida para llegar al `objetivo`. */
  async sugerido(u: AuthUser, umbral = 3, objetivo = 6) {
    const prods = await this.prisma.producto.findMany({
      where: { negocioId: u.negocioId, activo: true, stock: { lt: umbral } },
      orderBy: [{ stock: 'asc' }, { nombre: 'asc' }],
      select: { id: true, nombre: true, sku: true, stock: true, costo: true },
    });
    return prods.map((p) => ({ ...p, sugerida: Math.max(1, objetivo - p.stock) }));
  }

  async crearCompra(u: AuthUser, input: CrearCompraInput) {
    const cant = agrupar(input.items, (i) => i.cantidad);
    await this.validarProductos(this.prisma, u.negocioId, [...cant.keys()]);
    return this.prisma.$transaction(async (tx) => {
      const n = await tx.negocio.update({ where: { id: u.negocioId }, data: { folioCompra: { increment: 1 } }, select: { folioCompra: true } });
      const c = await tx.compra.create({
        data: {
          negocioId: u.negocioId,
          folio: n.folioCompra,
          proveedor: input.proveedor ?? null,
          nota: input.nota ?? null,
          creadaPorId: u.id,
          items: { create: [...cant].map(([productoId, cantidadPedida]) => ({ productoId, cantidadPedida })) },
        },
        include: incluirCompra,
      });
      return c;
    });
  }

  listar(u: AuthUser) {
    return this.prisma.compra.findMany({
      where: { negocioId: u.negocioId },
      include: { creadaPor: { select: { nombre: true } }, _count: { select: { items: true } } },
      orderBy: [{ estado: 'asc' }, { creadaEn: 'desc' }],
      take: 100,
    });
  }

  async obtener(u: AuthUser, id: string) {
    const c = await this.prisma.compra.findFirst({ where: { id, negocioId: u.negocioId }, include: incluirCompra });
    if (!c) throw new NotFoundException('Lista de surtido no encontrada');
    return c;
  }

  /** Edita una lista que aún no se recibe: proveedor, nota y/o renglones completos. */
  async actualizar(u: AuthUser, id: string, input: Partial<CrearCompraInput>) {
    const c = await this.prisma.compra.findFirst({ where: { id, negocioId: u.negocioId }, select: { estado: true } });
    if (!c) throw new NotFoundException('Lista de surtido no encontrada');
    if (c.estado !== 'BORRADOR') throw new BadRequestException('Solo se puede editar una lista que aún no se recibe');
    const cant = input.items ? agrupar(input.items, (i) => i.cantidad) : null;
    if (cant) await this.validarProductos(this.prisma, u.negocioId, [...cant.keys()]);
    await this.prisma.$transaction(async (tx) => {
      await tx.compra.update({
        where: { id },
        data: { ...(input.proveedor !== undefined ? { proveedor: input.proveedor } : {}), ...(input.nota !== undefined ? { nota: input.nota } : {}) },
      });
      if (cant) {
        await tx.compraItem.deleteMany({ where: { compraId: id } });
        await tx.compraItem.createMany({ data: [...cant].map(([productoId, cantidadPedida]) => ({ compraId: id, productoId, cantidadPedida })) });
      }
    });
    return this.obtener(u, id);
  }

  async cancelar(u: AuthUser, id: string) {
    const r = await this.prisma.compra.updateMany({ where: { id, negocioId: u.negocioId, estado: 'BORRADOR' }, data: { estado: 'CANCELADA' } });
    if (r.count === 0) throw new BadRequestException('La lista no existe o ya no se puede cancelar');
    return this.obtener(u, id);
  }

  /** Suma al stock lo que de verdad llegó y deja los movimientos. La compra ya debe estar marcada RECIBIDA. */
  private async aplicarRecepcion(tx: Tx, u: AuthUser, compraId: string, items: Array<{ productoId: string; cantidadRecibida: number; costo?: number }>) {
    const porProducto = new Map<string, { cantidadRecibida: number; costo?: number }>();
    for (const i of items) {
      const x = porProducto.get(i.productoId) ?? { cantidadRecibida: 0 };
      x.cantidadRecibida += i.cantidadRecibida;
      if (i.costo !== undefined) x.costo = i.costo;
      porProducto.set(i.productoId, x);
    }
    await this.validarProductos(tx, u.negocioId, [...porProducto.keys()]);
    for (const [productoId, r] of porProducto) {
      await tx.compraItem.upsert({
        where: { compraId_productoId: { compraId, productoId } },
        create: { compraId, productoId, cantidadPedida: 0, cantidadRecibida: r.cantidadRecibida, costo: r.costo ?? null },
        update: { cantidadRecibida: r.cantidadRecibida, costo: r.costo ?? null },
      });
      if (r.cantidadRecibida > 0) {
        // El costo del lote pasa a ser el costo vigente del producto ("último costo").
        if (r.costo !== undefined) await tx.producto.update({ where: { id: productoId }, data: { costo: r.costo } });
        await moverStock(tx, { negocioId: u.negocioId, productoId, delta: r.cantidadRecibida, tipo: 'ENTRADA', usuarioId: u.id, costo: r.costo, compraId });
      }
    }
  }

  async recibir(u: AuthUser, id: string, input: RecibirCompraInput) {
    await this.prisma.$transaction(async (tx) => {
      // Se reclama primero: dos "Recibir" simultáneos no suman el stock dos veces.
      const r = await tx.compra.updateMany({
        where: { id, negocioId: u.negocioId, estado: 'BORRADOR' },
        data: { estado: 'RECIBIDA', recibidaEn: new Date(), recibidaPorId: u.id, ...(input.nota !== undefined ? { nota: input.nota } : {}) },
      });
      if (r.count === 0) throw new BadRequestException('La lista no existe o ya fue recibida o cancelada');
      await this.aplicarRecepcion(tx, u, id, input.items);
    });
    return this.obtener(u, id);
  }

  /** Entrada sin lista previa: llegó mercancía y se registra de una vez. */
  async entradaDirecta(u: AuthUser, input: EntradaDirectaInput) {
    const id = await this.prisma.$transaction(async (tx) => {
      const n = await tx.negocio.update({ where: { id: u.negocioId }, data: { folioCompra: { increment: 1 } }, select: { folioCompra: true } });
      const c = await tx.compra.create({
        data: {
          negocioId: u.negocioId,
          folio: n.folioCompra,
          proveedor: input.proveedor ?? null,
          nota: input.nota ?? null,
          estado: 'RECIBIDA',
          creadaPorId: u.id,
          recibidaEn: new Date(),
          recibidaPorId: u.id,
        },
      });
      await this.aplicarRecepcion(tx, u, c.id, input.items.map((i) => ({ productoId: i.productoId, cantidadRecibida: i.cantidad, costo: i.costo })));
      return c.id;
    });
    return this.obtener(u, id);
  }

  /** Corrige el stock a un conteo físico, con motivo. */
  async ajustar(u: AuthUser, input: AjusteInventarioInput) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.producto.findFirst({ where: { id: input.productoId, negocioId: u.negocioId }, select: { stock: true } });
      if (!p) throw new NotFoundException('Producto no encontrado');
      const delta = input.stockNuevo - p.stock;
      if (delta === 0) throw new BadRequestException('El stock ya es ese número');
      const stock = await moverStock(tx, { negocioId: u.negocioId, productoId: input.productoId, delta, tipo: 'AJUSTE', usuarioId: u.id, nota: input.motivo });
      return { productoId: input.productoId, stock };
    });
  }

  /** Bitácora completa (solo lectura: no existe forma de editar ni borrar movimientos). */
  movimientos(u: AuthUser, f: { productoId?: string; tipo?: string; desde?: Date; hasta?: Date } = {}) {
    const tipos = ['ENTRADA', 'AJUSTE', 'VENTA', 'DEVOLUCION', 'ENTREGA'];
    return this.prisma.movimientoInventario.findMany({
      where: {
        negocioId: u.negocioId,
        ...(f.productoId ? { productoId: f.productoId } : {}),
        ...(f.tipo && tipos.includes(f.tipo) ? { tipo: f.tipo as 'ENTRADA' } : {}),
        ...(f.desde || f.hasta ? { creadoEn: { ...(f.desde ? { gte: f.desde } : {}), ...(f.hasta ? { lt: f.hasta } : {}) } } : {}),
      },
      include: {
        producto: { select: { nombre: true, sku: true } },
        usuario: { select: { nombre: true } },
        compra: { select: { folio: true, proveedor: true } },
        venta: { select: { folio: true, cliente: { select: { nombre: true } } } },
      },
      orderBy: { creadoEn: 'desc' },
      take: 500,
    });
  }
}

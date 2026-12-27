import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@muebles/database';

type Tx = Prisma.TransactionClient;

/**
 * Único punto por donde cambian las existencias: actualiza el stock y deja el renglón en la bitácora
 * (quién, cuánto y cómo quedó). Debe llamarse dentro de una transacción.
 */
export async function moverStock(
  tx: Tx,
  m: {
    negocioId: string;
    productoId: string;
    /** Con signo: + entra, − sale. */
    delta: number;
    tipo: 'ENTRADA' | 'AJUSTE' | 'VENTA' | 'DEVOLUCION' | 'ENTREGA';
    usuarioId: string;
    costo?: Prisma.Decimal | number | null;
    compraId?: string;
    ventaId?: string;
    nota?: string;
  },
) {
  const p = await tx.producto.update({ where: { id: m.productoId }, data: { stock: { increment: m.delta } }, select: { stock: true, nombre: true } });
  // Dos ventas simultáneas no pueden dejar el stock en negativo: la transacción completa se revierte.
  if (p.stock < 0) throw new BadRequestException(`Stock insuficiente de "${p.nombre}"`);
  await tx.movimientoInventario.create({
    data: {
      negocioId: m.negocioId,
      productoId: m.productoId,
      tipo: m.tipo,
      cantidad: m.delta,
      stockDespues: p.stock,
      costo: m.costo ?? null,
      compraId: m.compraId,
      ventaId: m.ventaId,
      usuarioId: m.usuarioId,
      nota: m.nota,
    },
  });
  return p.stock;
}

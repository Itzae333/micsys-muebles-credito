import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type RecursoLimitado = 'usuarios' | 'clientes' | 'ventasMes';

@Injectable()
export class MembresiaService {
  constructor(private readonly prisma: PrismaService) {}

  private inicioMes() {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  }

  async uso(negocioId: string) {
    const [usuarios, clientes, ventasMes] = await Promise.all([
      this.prisma.usuario.count({ where: { negocioId, activo: true } }),
      this.prisma.cliente.count({ where: { negocioId } }),
      this.prisma.venta.count({ where: { negocioId, fecha: { gte: this.inicioMes() } } }),
    ]);
    return { usuarios, clientes, ventasMes };
  }

  async resumen(negocioId: string) {
    const n = await this.prisma.negocio.findUnique({
      where: { id: negocioId },
      include: { plan: true, pagosMembresia: { orderBy: { creadoEn: 'desc' }, take: 12 } },
    });
    if (!n) throw new NotFoundException('Negocio no encontrado');
    const vigente =
      (n.estado === 'ACTIVO' || n.estado === 'PRUEBA') && (!n.vigenteHasta || n.vigenteHasta > new Date());
    return {
      negocio: { id: n.id, nombre: n.nombre, estado: n.estado, vigenteHasta: n.vigenteHasta, vigente, firmaCobro: n.firmaCobro, firmaVenta: n.firmaVenta },
      plan: n.plan,
      uso: await this.uso(negocioId),
      pagos: n.pagosMembresia,
      comisionVentaPct: n.comisionVentaPct,
      comisionCobroPct: n.comisionCobroPct,
      comisionVentaFija: n.comisionVentaFija,
      comisionCobroFija: n.comisionCobroFija,
    };
  }

  /** Lanza 402 si crear un recurso más rebasaría el límite del plan. */
  async assertLimite(negocioId: string, recurso: RecursoLimitado) {
    const n = await this.prisma.negocio.findUniqueOrThrow({ where: { id: negocioId }, include: { plan: true } });
    const limite = { usuarios: n.plan.maxUsuarios, clientes: n.plan.maxClientes, ventasMes: n.plan.maxVentasMes }[recurso];
    if (limite == null) return;
    const actual = (await this.uso(negocioId))[recurso];
    if (actual >= limite) {
      const nombre = { usuarios: 'usuarios', clientes: 'clientes', ventasMes: 'ventas por mes' }[recurso];
      throw new HttpException(
        `Tu plan ${n.plan.nombre} permite hasta ${limite} ${nombre}. Mejora tu plan para continuar.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }

  async actualizarComisiones(
    negocioId: string,
    b: { comisionVentaPct?: number; comisionCobroPct?: number; comisionVentaFija?: number | null; comisionCobroFija?: number | null },
  ) {
    return this.prisma.negocio.update({
      where: { id: negocioId },
      data: b,
      select: { comisionVentaPct: true, comisionCobroPct: true, comisionVentaFija: true, comisionCobroFija: true },
    });
  }

  async actualizarFirmas(negocioId: string, b: { firmaCobro?: 'NO' | 'OPCIONAL' | 'OBLIGATORIA'; firmaVenta?: 'NO' | 'OPCIONAL' | 'OBLIGATORIA' }) {
    return this.prisma.negocio.update({ where: { id: negocioId }, data: b, select: { firmaCobro: true, firmaVenta: true } });
  }
}

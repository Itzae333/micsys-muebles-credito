import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  aCentavos,
  esAdmin,
  generarCuotas,
  puedeCobrar,
  puedeVender,
} from '@muebles/shared';
import type { CancelarVentaInput, CrearVentaInput, EntregarVentaInput, FirmarVentaInput, Rol } from '@muebles/shared';
import type { Prisma } from '@muebles/database';
import type { AuthUser } from '../common/auth-user';
import { montoComisionCents, resolverRegla } from '../common/comision';
import { cents, dec } from '../common/dinero';
import { moverStock } from '../inventario/movimientos';
import { MembresiaService } from '../membresia/membresia.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class VentasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membresia: MembresiaService,
  ) {}

  /** Admin ve todo el negocio; vendedores/cobradores solo lo suyo. */
  private alcance(u: AuthUser): Prisma.VentaWhereInput {
    const base: Prisma.VentaWhereInput = { negocioId: u.negocioId };
    if (esAdmin(u.rol)) return base;
    return { ...base, OR: [{ vendedorId: u.id }, { cobradorId: u.id }] };
  }

  async listar(
    u: AuthUser,
    f: { estado?: string; q?: string; clienteId?: string; vendedorId?: string; cobradorId?: string; rutaId?: string; entrega?: string },
  ) {
    const where: Prisma.VentaWhereInput = {
      AND: [
        this.alcance(u),
        f.estado ? { estado: f.estado as never } : {},
        f.clienteId ? { clienteId: f.clienteId } : {},
        f.vendedorId ? { vendedorId: f.vendedorId } : {},
        f.cobradorId ? { cobradorId: f.cobradorId } : {},
        f.rutaId ? { rutaId: f.rutaId } : {},
        f.entrega === 'PENDIENTE' ? { entregadaEn: null, estado: 'ACTIVA' } : {},
        f.entrega === 'ENTREGADA' ? { entregadaEn: { not: null } } : {},
        f.q
          ? {
              OR: [
                { cliente: { nombre: { contains: f.q, mode: 'insensitive' } } },
                ...(Number.isInteger(+f.q) ? [{ folio: +f.q }] : []),
              ],
            }
          : {},
      ],
    };
    return this.prisma.venta.findMany({
      where,
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true } },
        vendedor: { select: { id: true, nombre: true } },
        cobrador: { select: { id: true, nombre: true } },
      },
      orderBy: { fecha: 'desc' },
      take: 300,
    });
  }

  async obtener(u: AuthUser, id: string) {
    const v = await this.prisma.venta.findFirst({
      where: { AND: [this.alcance(u), { id }] },
      include: {
        cliente: true,
        vendedor: { select: { id: true, nombre: true } },
        cobrador: { select: { id: true, nombre: true } },
        ruta: { select: { id: true, nombre: true } },
        entregadaPor: { select: { id: true, nombre: true } },
        negocio: { select: { nombre: true, firmaVenta: true } },
        firma: { select: { imagen: true, firmante: true, creadaEn: true, hash: true } },
        items: { include: { producto: { select: { nombre: true, sku: true } } } },
        cuotas: { orderBy: { numero: 'asc' } },
        abonos: {
          orderBy: { fecha: 'desc' },
          include: { cobradoPor: { select: { id: true, nombre: true } } },
        },
      },
    });
    if (!v) throw new NotFoundException('Venta no encontrada');
    return v;
  }

  async crear(u: AuthUser, input: CrearVentaInput) {
    await this.membresia.assertLimite(u.negocioId, 'ventasMes');
    if (!puedeVender(u.rol)) throw new BadRequestException('Tu rol no puede registrar ventas');

    // Un vendedor sin rol de administración siempre vende a su nombre.
    const vendedorId = esAdmin(u.rol) ? (input.vendedorId ?? u.id) : u.id;

    const [cliente, vendedor, ruta] = await Promise.all([
      this.prisma.cliente.findFirst({ where: { id: input.clienteId, negocioId: u.negocioId } }),
      this.prisma.usuario.findFirst({ where: { id: vendedorId, negocioId: u.negocioId, activo: true } }),
      input.rutaId ? this.prisma.ruta.findFirst({ where: { id: input.rutaId, negocioId: u.negocioId } }) : null,
    ]);
    if (!cliente) throw new BadRequestException('Cliente no encontrado');
    if (!vendedor || !puedeVender(vendedor.rol as Rol)) throw new BadRequestException('Vendedor no válido');
    if (input.rutaId && !ruta) throw new BadRequestException('Ruta no encontrada');

    const cobradorId = input.cobradorId ?? ruta?.cobradorId ?? null;
    if (cobradorId) {
      const c = await this.prisma.usuario.findFirst({ where: { id: cobradorId, negocioId: u.negocioId, activo: true } });
      if (!c || !puedeCobrar(c.rol as Rol)) throw new BadRequestException('Cobrador no válido');
    }

    // Productos: agrupar cantidades por producto y validar existencia/stock.
    const ids = [...new Set(input.items.map((i) => i.productoId))];
    const productos = await this.prisma.producto.findMany({
      where: { id: { in: ids }, negocioId: u.negocioId, activo: true },
    });
    if (productos.length !== ids.length) throw new BadRequestException('Algún producto no existe o está inactivo');
    const porId = new Map(productos.map((p) => [p.id, p]));
    const pedido = new Map<string, number>();
    for (const i of input.items) pedido.set(i.productoId, (pedido.get(i.productoId) ?? 0) + i.cantidad);
    for (const [pid, cant] of pedido) {
      const p = porId.get(pid)!;
      if (p.stock < cant) throw new BadRequestException(`Stock insuficiente de "${p.nombre}" (hay ${p.stock})`);
    }

    let totalCents = 0;
    let costoCents = 0;
    const items = input.items.map((i) => {
      const p = porId.get(i.productoId)!;
      const precio = i.precioCredito != null ? aCentavos(i.precioCredito) : cents(p.precioCredito);
      totalCents += precio * i.cantidad;
      costoCents += cents(p.costo) * i.cantidad;
      return { productoId: p.id, cantidad: i.cantidad, costo: p.costo, precioCredito: dec(precio) };
    });

    const engancheCents = aCentavos(input.enganche);
    const f = input.fechaPrimerPago;
    const primerPago = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()));
    let cuotas;
    try {
      cuotas = generarCuotas({
        totalCents,
        engancheCents,
        numPagos: input.numPagos,
        montoPagoCents: aCentavos(input.montoPago),
        periodicidad: input.periodicidad,
        fechaPrimerPago: primerPago,
      });
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const saldoCents = totalCents - engancheCents;

    return this.prisma.$transaction(async (tx) => {
      const negocio = await tx.negocio.update({
        where: { id: u.negocioId },
        data: { folioVenta: { increment: 1 }, ...(engancheCents > 0 ? { folioRecibo: { increment: 1 } } : {}) },
      });

      const venta = await tx.venta.create({
        data: {
          negocioId: u.negocioId,
          folio: negocio.folioVenta,
          clienteId: cliente.id,
          vendedorId,
          cobradorId,
          rutaId: ruta?.id ?? null,
          total: dec(totalCents),
          costoTotal: dec(costoCents),
          enganche: dec(engancheCents),
          saldo: dec(saldoCents),
          numPagos: input.numPagos,
          montoPago: dec(aCentavos(input.montoPago)),
          periodicidad: input.periodicidad,
          fechaPrimerPago: primerPago,
          items: { create: items },
          cuotas: { create: cuotas.map((c) => ({ numero: c.numero, fechaVence: c.fechaVence, monto: dec(c.montoCents) })) },
        },
      });

      for (const [pid, cant] of pedido) {
        await moverStock(tx, { negocioId: u.negocioId, productoId: pid, delta: -cant, tipo: 'VENTA', usuarioId: u.id, ventaId: venta.id });
      }

      // El enganche es dinero recibido por el vendedor: entra a su corte como un abono tipo ENGANCHE.
      if (engancheCents > 0) {
        await tx.abono.create({
          data: {
            negocioId: u.negocioId,
            ventaId: venta.id,
            cobradoPorId: u.id,
            pagadoPor: cliente.nombre,
            monto: dec(engancheCents),
            tipo: 'ENGANCHE',
            metodo: input.metodoEnganche,
            folioRecibo: negocio.folioRecibo,
            idCliente: randomUUID(),
          },
        });
      }

      const regla = resolverRegla(
        { pct: vendedor.comisionVentaPct, fija: vendedor.comisionVentaFija },
        { pct: negocio.comisionVentaPct, fija: negocio.comisionVentaFija },
        esAdmin(vendedor.rol as Rol),
      );
      const comision = montoComisionCents(regla, totalCents);
      if (comision > 0) {
        await tx.comision.create({
          data: {
            negocioId: u.negocioId,
            usuarioId: vendedor.id,
            tipo: 'VENTA',
            ventaId: venta.id,
            base: dec(totalCents),
            porcentaje: regla.pct,
            esFijo: regla.esFijo,
            monto: dec(comision),
          },
        });
      }
      return venta;
    });
  }

  /** Cancela la venta (se anula) o la marca como recuperada (se recogió el mueble). */
  async cancelar(u: AuthUser, id: string, input: CancelarVentaInput) {
    const v = await this.prisma.venta.findFirst({
      where: { id, negocioId: u.negocioId },
      include: { items: true, abonos: { where: { anulado: false } } },
    });
    if (!v) throw new NotFoundException('Venta no encontrada');
    if (v.estado !== 'ACTIVA') throw new BadRequestException('Solo se pueden cancelar ventas activas');
    if (input.estado === 'CANCELADA' && v.abonos.some((a) => a.tipo === 'ABONO')) {
      throw new BadRequestException(
        'La venta ya tiene abonos. Anula los abonos primero, o márcala como RECUPERADA si se recogió el mueble.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Mueble de regreso al inventario.
      for (const i of v.items) {
        await moverStock(tx, { negocioId: u.negocioId, productoId: i.productoId, delta: i.cantidad, tipo: 'DEVOLUCION', usuarioId: u.id, ventaId: v.id, nota: `Venta ${input.estado === 'CANCELADA' ? 'cancelada' : 'recuperada'}` });
      }
      // Comisiones de venta aún no pagadas dejan de proceder.
      await tx.comision.updateMany({
        where: { ventaId: v.id, estado: 'PENDIENTE' },
        data: { estado: 'CANCELADA' },
      });
      // Venta anulada: el enganche pendiente de rendir se anula (si ya se rindió, se devuelve fuera del sistema).
      if (input.estado === 'CANCELADA') {
        await tx.abono.updateMany({
          where: { ventaId: v.id, tipo: 'ENGANCHE', rendicionId: null, anulado: false },
          data: { anulado: true, anuladoMotivo: `Venta cancelada: ${input.motivo}` },
        });
      }
      return tx.venta.update({
        where: { id: v.id },
        data: { estado: input.estado, ...(input.estado === 'CANCELADA' ? { saldo: 0 } : {}) },
      });
    });
  }

  /** Marca que la mercancía ya se entregó al cliente. */
  async entregar(u: AuthUser, id: string, input: EntregarVentaInput) {
    const v = await this.prisma.venta.findFirst({
      where: { AND: [this.alcance(u), { id }] },
      select: { firma: { select: { id: true } }, negocio: { select: { firmaVenta: true } }, items: { select: { productoId: true, cantidad: true } } },
    });
    if (v?.negocio.firmaVenta === 'OBLIGATORIA' && !v.firma) {
      throw new BadRequestException('Falta la firma del cliente: pídela antes de marcar la entrega');
    }
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.venta.updateMany({
        where: { AND: [this.alcance(u), { id, estado: 'ACTIVA', entregadaEn: null }] },
        data: { entregadaEn: new Date(), entregadaPorId: u.id, notaEntrega: input.nota ?? null },
      });
      if (r.count === 0) throw new BadRequestException('La venta no existe, no está activa o ya se entregó');
      // Bitácora: quién sacó qué de la bodega hacia el cliente (el stock ya se descontó al vender).
      for (const i of v?.items ?? []) {
        await moverStock(tx, { negocioId: u.negocioId, productoId: i.productoId, delta: 0, tipo: 'ENTREGA', usuarioId: u.id, ventaId: id, nota: `Entrega al cliente (${i.cantidad} pza)${input.nota ? ` · ${input.nota}` : ''}` });
      }
    });
    return this.obtener(u, id);
  }

  /** Firma del cliente en pantalla (una sola por venta; no se reemplaza). */
  async firmar(u: AuthUser, id: string, input: FirmarVentaInput) {
    const v = await this.prisma.venta.findFirst({
      where: { AND: [this.alcance(u), { id }] },
      select: { id: true, folio: true, total: true, estado: true, fecha: true, cliente: { select: { nombre: true } }, firma: { select: { id: true } } },
    });
    if (!v) throw new NotFoundException('Venta no encontrada');
    if (v.estado === 'CANCELADA') throw new BadRequestException('La venta está cancelada');
    if (v.firma) throw new BadRequestException('Esta venta ya tiene firma');
    const huella = [input.imagen, v.id, v.folio, String(v.total), v.cliente.nombre, v.fecha.toISOString(), u.negocioId].join('|');
    await this.prisma.firma.create({
      data: {
        negocioId: u.negocioId,
        ventaId: v.id,
        firmante: v.cliente.nombre,
        imagen: input.imagen,
        hash: createHash('sha256').update(huella).digest('hex'),
        lat: input.lat,
        lng: input.lng,
        capturadaPorId: u.id,
      },
    });
    return this.obtener(u, id);
  }
}

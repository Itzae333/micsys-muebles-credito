import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { aCentavos, esAdmin, generarCuotas } from '@muebles/shared';
import type { ConvertirCotizacionInput, CrearCotizacionInput } from '@muebles/shared';
import type { Prisma } from '@muebles/database';
import type { AuthUser } from '../common/auth-user';
import { cents, dec } from '../common/dinero';
import { sumarDias } from '../common/tiempo';
import { PrismaService } from '../prisma/prisma.service';
import { VentasService } from '../ventas/ventas.service';

@Injectable()
export class CotizacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ventas: VentasService,
  ) {}

  private alcance(u: AuthUser): Prisma.CotizacionWhereInput {
    const base: Prisma.CotizacionWhereInput = { negocioId: u.negocioId };
    return esAdmin(u.rol) ? base : { ...base, vendedorId: u.id };
  }

  /** VENCIDA se calcula: una cotización vigente cuya fecha límite ya pasó. */
  private conEstado<T extends { estado: string; vigenteHasta: Date }>(c: T) {
    const vencida = c.estado === 'VIGENTE' && c.vigenteHasta.getTime() < Date.now();
    return { ...c, estadoEfectivo: vencida ? 'VENCIDA' : c.estado };
  }

  async listar(u: AuthUser, f: { estado?: string; q?: string }) {
    const ahora = new Date();
    const filtroEstado: Prisma.CotizacionWhereInput =
      f.estado === 'VENCIDA'
        ? { estado: 'VIGENTE', vigenteHasta: { lt: ahora } }
        : f.estado === 'VIGENTE'
          ? { estado: 'VIGENTE', vigenteHasta: { gte: ahora } }
          : f.estado === 'CONVERTIDA' || f.estado === 'CANCELADA'
            ? { estado: f.estado }
            : {};
    const rows = await this.prisma.cotizacion.findMany({
      where: {
        AND: [
          this.alcance(u),
          filtroEstado,
          f.q
            ? {
                OR: [
                  { nombreCliente: { contains: f.q, mode: 'insensitive' } },
                  ...(Number.isInteger(+f.q) ? [{ folio: +f.q }] : []),
                ],
              }
            : {},
        ],
      },
      include: { vendedor: { select: { id: true, nombre: true } }, venta: { select: { id: true, folio: true } } },
      orderBy: { fecha: 'desc' },
      take: 300,
    });
    return rows.map((c) => this.conEstado(c));
  }

  async obtener(u: AuthUser, id: string) {
    const c = await this.prisma.cotizacion.findFirst({
      where: { AND: [this.alcance(u), { id }] },
      include: {
        cliente: true,
        negocio: { select: { nombre: true } },
        vendedor: { select: { id: true, nombre: true, telefono: true } },
        venta: { select: { id: true, folio: true } },
        items: { include: { producto: { select: { nombre: true, sku: true } } } },
      },
    });
    if (!c) throw new NotFoundException('Cotización no encontrada');
    return this.conEstado(c);
  }

  async crear(u: AuthUser, input: CrearCotizacionInput) {
    let nombre = input.nombreCliente ?? '';
    let telefono = input.telefonoCliente ?? null;
    if (input.clienteId) {
      const cl = await this.prisma.cliente.findFirst({ where: { id: input.clienteId, negocioId: u.negocioId } });
      if (!cl) throw new BadRequestException('Cliente no encontrado');
      nombre = cl.nombre;
      telefono = cl.telefono;
    }

    const ids = [...new Set(input.items.map((i) => i.productoId))];
    const productos = await this.prisma.producto.findMany({
      where: { id: { in: ids }, negocioId: u.negocioId, activo: true },
    });
    if (productos.length !== ids.length) throw new BadRequestException('Algún producto no existe o está inactivo');
    const porId = new Map(productos.map((p) => [p.id, p]));

    let totalCents = 0;
    const items = input.items.map((i) => {
      const p = porId.get(i.productoId)!;
      const precio = i.precioCredito != null ? aCentavos(i.precioCredito) : cents(p.precioCredito);
      totalCents += precio * i.cantidad;
      return { productoId: p.id, cantidad: i.cantidad, precioCredito: dec(precio) };
    });

    const engancheCents = aCentavos(input.enganche);
    const f = input.fechaPrimerPago;
    const primerPago = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()));
    try {
      generarCuotas({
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

    return this.prisma.$transaction(async (tx) => {
      const negocio = await tx.negocio.update({
        where: { id: u.negocioId },
        data: { folioCotizacion: { increment: 1 } },
      });
      return tx.cotizacion.create({
        data: {
          negocioId: u.negocioId,
          folio: negocio.folioCotizacion,
          clienteId: input.clienteId ?? null,
          nombreCliente: nombre,
          telefonoCliente: telefono,
          vendedorId: u.id,
          vigenteHasta: sumarDias(new Date(), input.vigenciaDias),
          total: dec(totalCents),
          enganche: dec(engancheCents),
          numPagos: input.numPagos,
          montoPago: dec(aCentavos(input.montoPago)),
          periodicidad: input.periodicidad,
          fechaPrimerPago: primerPago,
          notas: input.notas ?? null,
          items: { create: items },
        },
      });
    });
  }

  async cancelar(u: AuthUser, id: string) {
    const r = await this.prisma.cotizacion.updateMany({
      where: { AND: [this.alcance(u), { id, estado: 'VIGENTE' }] },
      data: { estado: 'CANCELADA' },
    });
    if (r.count === 0) throw new BadRequestException('Cotización no encontrada o ya no está vigente');
    return { ok: true };
  }

  /** Convierte la cotización en venta (reserva stock y genera el calendario). */
  async convertir(u: AuthUser, id: string, input: ConvertirCotizacionInput) {
    const c = await this.prisma.cotizacion.findFirst({
      where: { AND: [this.alcance(u), { id }] },
      include: { items: true },
    });
    if (!c) throw new NotFoundException('Cotización no encontrada');
    if (c.estado !== 'VIGENTE') throw new BadRequestException('La cotización ya no está vigente');
    if (c.vigenteHasta.getTime() < Date.now()) throw new BadRequestException('La cotización está vencida; crea una nueva');

    const clienteId = c.clienteId ?? input.clienteId;
    if (!clienteId) throw new BadRequestException('Selecciona o registra al cliente para convertir la cotización');

    // Se reclama primero para que dos conversiones simultáneas no generen dos ventas.
    const reclamo = await this.prisma.cotizacion.updateMany({
      where: { id: c.id, negocioId: u.negocioId, estado: 'VIGENTE' },
      data: { estado: 'CONVERTIDA' },
    });
    if (reclamo.count === 0) throw new BadRequestException('La cotización ya fue convertida');

    try {
      const venta = await this.ventas.crear(u, {
        clienteId,
        vendedorId: c.vendedorId,
        rutaId: input.rutaId ?? undefined,
        cobradorId: input.cobradorId ?? undefined,
        items: c.items.map((i) => ({
          productoId: i.productoId,
          cantidad: i.cantidad,
          precioCredito: Number(i.precioCredito),
        })),
        enganche: Number(c.enganche),
        numPagos: c.numPagos,
        montoPago: Number(c.montoPago),
        periodicidad: c.periodicidad,
        fechaPrimerPago: input.fechaPrimerPago ?? c.fechaPrimerPago,
        metodoEnganche: input.metodoEnganche,
      });
      await this.prisma.cotizacion.update({
        where: { id: c.id },
        data: { ventaId: venta.id, clienteId },
      });
      return venta;
    } catch (e) {
      await this.prisma.cotizacion.updateMany({
        where: { id: c.id, negocioId: u.negocioId, estado: 'CONVERTIDA', ventaId: null },
        data: { estado: 'VIGENTE' },
      });
      throw e;
    }
  }
}

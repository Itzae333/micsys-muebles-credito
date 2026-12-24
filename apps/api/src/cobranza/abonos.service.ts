import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  aCentavos,
  aplicarPago,
  esAdmin,
  estadoCuota,
  puedeCobrar,
} from '@muebles/shared';
import type { RegistrarAbonoInput, Rol } from '@muebles/shared';
import type { Prisma } from '@muebles/database';
import type { AuthUser } from '../common/auth-user';
import { montoComisionCents, resolverRegla } from '../common/comision';
import { cents, dec } from '../common/dinero';
import { PrismaService } from '../prisma/prisma.service';

const incluirRecibo = {
  venta: { select: { id: true, folio: true, saldo: true, cliente: { select: { nombre: true, domicilio: true } } } },
  cobradoPor: { select: { id: true, nombre: true } },
} satisfies Prisma.AbonoInclude;

@Injectable()
export class AbonosService {
  constructor(private readonly prisma: PrismaService) {}

  /** `estricto=false` en la sincronización offline: un cobro ya capturado nunca se rechaza por falta de firma. */
  async registrar(u: AuthUser, input: RegistrarAbonoInput, estricto = true) {
    if (!puedeCobrar(u.rol)) throw new ForbiddenException('Tu rol no puede registrar cobros');

    // Idempotencia: la misma captura offline enviada dos veces no duplica el cobro.
    const previo = await this.prisma.abono.findUnique({ where: { idCliente: input.idCliente }, include: incluirRecibo });
    if (previo) {
      if (previo.negocioId !== u.negocioId) throw new ConflictException('Identificador de captura en uso');
      return { ...previo, duplicado: true };
    }

    const venta = await this.prisma.venta.findFirst({
      where: { id: input.ventaId, negocioId: u.negocioId },
      include: { cuotas: { orderBy: { numero: 'asc' } } },
    });
    if (!venta) throw new NotFoundException('Venta no encontrada');
    if (venta.estado !== 'ACTIVA') throw new BadRequestException('La venta ya no tiene saldo por cobrar');
    if (!esAdmin(u.rol) && venta.cobradorId && venta.cobradorId !== u.id) {
      throw new ForbiddenException('Esta cuenta está asignada a otro cobrador');
    }

    const montoCents = aCentavos(input.monto);
    const saldoCents = cents(venta.saldo);
    if (montoCents > saldoCents) {
      throw new BadRequestException(`El abono ($${input.monto}) excede el saldo ($${saldoCents / 100})`);
    }

    const { aplicaciones } = aplicarPago(
      venta.cuotas.map((c) => ({ id: c.id, montoCents: cents(c.monto), pagadoCents: cents(c.montoPagado) })),
      montoCents,
    );
    const cuotasPorId = new Map(venta.cuotas.map((c) => [c.id, c]));

    // La fecha viene del dispositivo (puede ser offline), pero nunca del futuro.
    const ahora = new Date();
    const fecha = input.fecha && input.fecha <= ahora ? input.fecha : ahora;

    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: u.id },
      include: { negocio: { select: { comisionCobroPct: true, comisionCobroFija: true, firmaCobro: true } } },
    });
    const regla = resolverRegla(
      { pct: usuario.comisionCobroPct, fija: usuario.comisionCobroFija },
      { pct: usuario.negocio.comisionCobroPct, fija: usuario.negocio.comisionCobroFija },
      esAdmin(usuario.rol as Rol),
    );
    const comision = montoComisionCents(regla, montoCents);
    if (estricto && usuario.negocio.firmaCobro === 'OBLIGATORIA' && !input.firma) {
      throw new BadRequestException('Se requiere la firma de quien pagó');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const negocio = await tx.negocio.update({
          where: { id: u.negocioId },
          data: { folioRecibo: { increment: 1 } },
          select: { folioRecibo: true },
        });

        const abono = await tx.abono.create({
          data: {
            negocioId: u.negocioId,
            ventaId: venta.id,
            cobradoPorId: u.id,
            pagadoPor: input.pagadoPor,
            monto: dec(montoCents),
            metodo: input.metodo,
            fecha,
            folioRecibo: negocio.folioRecibo,
            nota: input.nota,
            lat: input.lat,
            lng: input.lng,
            idCliente: input.idCliente,
          },
        });

        if (input.firma) {
          const huella = [input.firma, abono.id, abono.folioRecibo, montoCents, input.pagadoPor, fecha.toISOString(), u.negocioId].join('|');
          await tx.firma.create({
            data: {
              negocioId: u.negocioId,
              abonoId: abono.id,
              firmante: input.pagadoPor,
              imagen: input.firma,
              hash: createHash('sha256').update(huella).digest('hex'),
              lat: input.lat,
              lng: input.lng,
              capturadaPorId: u.id,
            },
          });
        }

        for (const a of aplicaciones) {
          const c = cuotasPorId.get(a.cuotaId)!;
          await tx.cuota.update({
            where: { id: c.id },
            data: { montoPagado: dec(a.nuevoPagadoCents), estado: estadoCuota(cents(c.monto), a.nuevoPagadoCents) },
          });
          await tx.abonoAplicacion.create({ data: { abonoId: abono.id, cuotaId: c.id, monto: dec(a.cents) } });
        }

        const nuevoSaldo = saldoCents - montoCents;
        await tx.venta.update({
          where: { id: venta.id },
          data: { saldo: dec(nuevoSaldo), ...(nuevoSaldo === 0 ? { estado: 'LIQUIDADA' } : {}) },
        });

        if (comision > 0) {
          await tx.comision.create({
            data: {
              negocioId: u.negocioId,
              usuarioId: u.id,
              tipo: 'COBRO',
              ventaId: venta.id,
              abonoId: abono.id,
              base: dec(montoCents),
              porcentaje: regla.pct,
              esFijo: regla.esFijo,
              monto: dec(comision),
            },
          });
        }

        return { ...(await tx.abono.findUniqueOrThrow({ where: { id: abono.id }, include: incluirRecibo })), duplicado: false };
      });
    } catch (e) {
      // Carrera: dos envíos simultáneos del mismo idCliente.
      if ((e as { code?: string }).code === 'P2002') {
        const ya = await this.prisma.abono.findUnique({ where: { idCliente: input.idCliente }, include: incluirRecibo });
        if (ya && ya.negocioId === u.negocioId) return { ...ya, duplicado: true };
      }
      throw e;
    }
  }

  /** Sincroniza capturas offline: procesa cada una y reporta el resultado individual. */
  async registrarLote(u: AuthUser, abonos: RegistrarAbonoInput[]) {
    const resultados: Array<{ idCliente: string; ok: boolean; duplicado?: boolean; folioRecibo?: number; error?: string }> = [];
    for (const a of abonos) {
      try {
        const r = await this.registrar(u, a, false);
        resultados.push({ idCliente: a.idCliente, ok: true, duplicado: r.duplicado, folioRecibo: r.folioRecibo });
      } catch (e) {
        resultados.push({ idCliente: a.idCliente, ok: false, error: (e as Error).message });
      }
    }
    return { resultados };
  }

  async anular(u: AuthUser, id: string, motivo: string) {
    const abono = await this.prisma.abono.findFirst({
      where: { id, negocioId: u.negocioId },
      include: { aplicaciones: { include: { cuota: true } }, comisiones: true, venta: true },
    });
    if (!abono) throw new NotFoundException('Abono no encontrado');
    if (abono.anulado) throw new BadRequestException('El abono ya está anulado');
    if (abono.tipo === 'ENGANCHE') {
      throw new BadRequestException('El enganche se anula cancelando la venta');
    }
    if (abono.rendicionId) {
      throw new BadRequestException('Este abono ya fue incluido en una rendición y no puede anularse');
    }
    if (abono.comisiones.some((c) => c.estado === 'PAGADA')) {
      throw new BadRequestException('La comisión de este cobro ya fue pagada');
    }

    return this.prisma.$transaction(async (tx) => {
      for (const ap of abono.aplicaciones) {
        const pagado = cents(ap.cuota.montoPagado) - cents(ap.monto);
        await tx.cuota.update({
          where: { id: ap.cuotaId },
          data: { montoPagado: dec(pagado), estado: estadoCuota(cents(ap.cuota.monto), pagado) },
        });
      }
      await tx.venta.update({
        where: { id: abono.ventaId },
        data: {
          saldo: dec(cents(abono.venta.saldo) + cents(abono.monto)),
          ...(abono.venta.estado === 'LIQUIDADA' ? { estado: 'ACTIVA' } : {}),
        },
      });
      await tx.comision.updateMany({ where: { abonoId: abono.id, estado: 'PENDIENTE' }, data: { estado: 'CANCELADA' } });
      return tx.abono.update({ where: { id: abono.id }, data: { anulado: true, anuladoMotivo: motivo } });
    });
  }

  async listar(
    u: AuthUser,
    f: { desde?: Date; hasta?: Date; cobradorId?: string; ventaId?: string; incluirAnulados?: boolean },
  ) {
    const where: Prisma.AbonoWhereInput = {
      negocioId: u.negocioId,
      ...(esAdmin(u.rol) ? (f.cobradorId ? { cobradoPorId: f.cobradorId } : {}) : { cobradoPorId: u.id }),
      ...(f.ventaId ? { ventaId: f.ventaId } : {}),
      ...(f.incluirAnulados ? {} : { anulado: false }),
      ...(f.desde || f.hasta ? { fecha: { ...(f.desde ? { gte: f.desde } : {}), ...(f.hasta ? { lt: f.hasta } : {}) } } : {}),
    };
    const items = await this.prisma.abono.findMany({
      where,
      include: incluirRecibo,
      orderBy: { fecha: 'desc' },
      take: 500,
    });
    const total = items.filter((a) => !a.anulado).reduce((s, a) => s + cents(a.monto), 0);
    return { items, total: total / 100 };
  }

  async recibo(u: AuthUser, id: string) {
    const a = await this.prisma.abono.findFirst({
      where: { id, negocioId: u.negocioId, ...(esAdmin(u.rol) ? {} : { cobradoPorId: u.id }) },
      include: { ...incluirRecibo, firma: { select: { imagen: true, firmante: true, creadaEn: true, hash: true } }, venta: { select: { id: true, folio: true, saldo: true, total: true, cliente: { select: { nombre: true, domicilio: true } } } } },
    });
    if (!a) throw new NotFoundException('Recibo no encontrado');
    const negocio = await this.prisma.negocio.findUniqueOrThrow({ where: { id: u.negocioId }, select: { nombre: true } });
    return { ...a, negocio: negocio.nombre };
  }
}

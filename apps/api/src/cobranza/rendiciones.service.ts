import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { aCentavos, esAdmin } from '@muebles/shared';
import type { CrearRendicionInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { cents, dec } from '../common/dinero';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RendicionesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Dinero cobrado que aún no se ha entregado, por persona. */
  async pendientes(u: AuthUser) {
    const abonos = await this.prisma.abono.findMany({
      where: { negocioId: u.negocioId, rendicionId: null, anulado: false, ...(esAdmin(u.rol) ? {} : { cobradoPorId: u.id }) },
      include: { cobradoPor: { select: { id: true, nombre: true } } },
      orderBy: { fecha: 'asc' },
    });
    type Fila = { cobrador: { id: string; nombre: string }; totalCents: number; abonos: number; enganches: number; desde: Date; aprobado: number; pendiente: number; lista: number[] };
    const filas = new Map<string, Fila>();
    for (const a of abonos) {
      const g = filas.get(a.cobradoPorId) ?? { cobrador: a.cobradoPor, totalCents: 0, abonos: 0, enganches: 0, desde: a.fecha, aprobado: 0, pendiente: 0, lista: [] };
      g.totalCents += cents(a.monto);
      g.abonos += 1;
      if (a.tipo === 'ENGANCHE') g.enganches += 1;
      filas.set(a.cobradoPorId, g);
    }
    // Gastos aprobados que aún no entran a un corte se descuentan de lo que debe entregar.
    // Quien solo tiene gastos aprobados (sin cobros) también aparece: la empresa le debe el reembolso.
    const gastos = await this.prisma.gasto.findMany({
      where: {
        negocioId: u.negocioId,
        rendicionId: null,
        estado: { in: ['APROBADO', 'PENDIENTE'] },
        ...(esAdmin(u.rol) ? {} : { usuarioId: u.id }),
      },
      select: { usuarioId: true, monto: true, estado: true, fecha: true, usuario: { select: { id: true, nombre: true } } },
      orderBy: { fecha: 'asc' },
    });
    for (const g of gastos) {
      let fila = filas.get(g.usuarioId);
      if (!fila) {
        if (g.estado !== 'APROBADO') continue; // un gasto por aprobar no genera corte por sí solo
        fila = { cobrador: g.usuario, totalCents: 0, abonos: 0, enganches: 0, desde: g.fecha, aprobado: 0, pendiente: 0, lista: [] };
        filas.set(g.usuarioId, fila);
      }
      if (g.estado === 'APROBADO') {
        fila.aprobado += cents(g.monto);
        fila.lista.push(cents(g.monto));
      } else fila.pendiente += cents(g.monto);
      if (g.fecha < fila.desde) fila.desde = g.fecha;
    }
    return [...filas.values()].map((g) => {
      // Si se difiere: solo entran los gastos (del más antiguo al más nuevo) que caben en lo cobrado.
      let usado = 0;
      for (const c of g.lista) if (usado + c <= g.totalCents) usado += c;
      return {
      cobrador: g.cobrador,
      /** Cobrado según el sistema. */
      total: g.totalCents / 100,
      gastos: g.aprobado / 100,
      gastosPendientes: g.pendiente / 100,
      /** Lo que debe entregar: cobrado menos gastos aprobados. Negativo = la empresa le debe esa cantidad. */
      aEntregar: (g.totalCents - g.aprobado) / 100,
      abonos: g.abonos,
      enganches: g.enganches,
      desde: g.desde,
      /** Lo que entregaría si los gastos que no caben en lo cobrado se dejan para el siguiente corte. */
      aEntregarDiferido: (g.totalCents - usado) / 100,
      };
    });
  }

  /**
   * Corte: el administrador recibe el dinero del cobrador y se compara contra lo registrado.
   * Si los gastos aprobados superan lo cobrado, la empresa le debe a la persona: hay que elegir
   * `modo` = REEMBOLSAR (se le paga ahora) o DIFERIR (solo se cierran los gastos que alcanzan).
   */
  async crear(u: AuthUser, input: CrearRendicionInput) {
    const cobrador = await this.prisma.usuario.findFirst({ where: { id: input.cobradorId, negocioId: u.negocioId } });
    if (!cobrador) throw new NotFoundException('Usuario no encontrado');

    return this.prisma.$transaction(async (tx) => {
      const abonos = await tx.abono.findMany({
        where: { negocioId: u.negocioId, cobradoPorId: cobrador.id, rendicionId: null, anulado: false },
        select: { id: true, monto: true },
      });
      const aprobados = await tx.gasto.findMany({
        where: { negocioId: u.negocioId, usuarioId: cobrador.id, rendicionId: null, estado: 'APROBADO' },
        select: { id: true, monto: true },
        orderBy: { fecha: 'asc' },
      });
      if (abonos.length === 0 && aprobados.length === 0) throw new BadRequestException('No hay cobros ni gastos aprobados pendientes para este usuario');

      const registrado = abonos.reduce((s, a) => s + cents(a.monto), 0);
      let gastos = aprobados;
      let esperado = registrado - gastos.reduce((s, g) => s + cents(g.monto), 0);
      let reembolso = false;

      if (esperado < 0) {
        if (!input.modo) {
          throw new BadRequestException('Los gastos aprobados superan lo cobrado: elige reembolsar a la persona o dejar los gastos para el siguiente corte');
        }
        if (input.modo === 'REEMBOLSAR') {
          reembolso = true;
        } else {
          // Solo entran los gastos (del más antiguo al más nuevo) que caben dentro de lo cobrado.
          let usado = 0;
          gastos = aprobados.filter((g) => {
            const c = cents(g.monto);
            if (usado + c > registrado) return false;
            usado += c;
            return true;
          });
          esperado = registrado - usado;
          if (abonos.length === 0 && gastos.length === 0) throw new BadRequestException('No hay nada que cerrar: ningún gasto cabe en lo cobrado. Usa "Reembolsar".');
        }
      }

      const monto = aCentavos(input.montoEntregado);
      // Positivo = a favor de la empresa (sobra o se pagó de menos); negativo = en contra.
      const diferencia = (reembolso ? -monto : monto) - esperado;
      const r = await tx.rendicion.create({
        data: {
          negocioId: u.negocioId,
          cobradorId: cobrador.id,
          recibidaPorId: u.id,
          montoRegistrado: dec(registrado),
          montoEntregado: dec(monto),
          gastos: dec(gastos.reduce((s, g) => s + cents(g.monto), 0)),
          reembolso,
          diferencia: dec(diferencia),
          nota: input.nota,
        },
      });
      if (abonos.length) await tx.abono.updateMany({ where: { id: { in: abonos.map((a) => a.id) } }, data: { rendicionId: r.id } });
      if (gastos.length) await tx.gasto.updateMany({ where: { id: { in: gastos.map((g) => g.id) } }, data: { rendicionId: r.id } });
      return { ...r, abonos: abonos.length };
    });
  }

  listar(u: AuthUser, f: { cobradorId?: string } = {}) {
    return this.prisma.rendicion.findMany({
      where: {
        negocioId: u.negocioId,
        ...(esAdmin(u.rol) ? (f.cobradorId ? { cobradorId: f.cobradorId } : {}) : { cobradorId: u.id }),
      },
      include: {
        cobrador: { select: { id: true, nombre: true } },
        recibidaPor: { select: { id: true, nombre: true } },
        _count: { select: { abonos: true } },
      },
      orderBy: { fecha: 'desc' },
      take: 200,
    });
  }

  async detalle(u: AuthUser, id: string) {
    const r = await this.prisma.rendicion.findFirst({
      where: { id, negocioId: u.negocioId, ...(esAdmin(u.rol) ? {} : { cobradorId: u.id }) },
      include: {
        cobrador: { select: { id: true, nombre: true } },
        recibidaPor: { select: { id: true, nombre: true } },
        gastosAplicados: { orderBy: { fecha: 'asc' } },
        abonos: {
          orderBy: { fecha: 'asc' },
          include: { venta: { select: { folio: true, cliente: { select: { nombre: true } } } } },
        },
      },
    });
    if (!r) throw new NotFoundException('Rendición no encontrada');
    return r;
  }
}

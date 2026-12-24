import { Body, ConflictException, Controller, Get, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import * as argon2 from 'argon2';
import { z } from 'zod';
import {
  actualizarPlanNegocioSchema,
  firmasConfigSchema,
  registrarPagoMembresiaSchema,
} from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Public, Roles } from '../common/decorators';
import { AdminKeyGuard } from '../common/guards';
import { dec } from '../common/dinero';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { MembresiaService } from './membresia.service';

const comisionesSchema = z.object({
  comisionVentaPct: z.number().min(0).max(100).optional(),
  comisionCobroPct: z.number().min(0).max(100).optional(),
  /** Monto fijo; null lo quita y vuelve al porcentaje. */
  comisionVentaFija: z.number().min(0).max(1_000_000).nullable().optional(),
  comisionCobroFija: z.number().min(0).max(1_000_000).nullable().optional(),
});
const planAdminSchema = z.object({
  nombre: z.string().min(2),
  precioMensual: z.number().min(0),
  maxUsuarios: z.number().int().positive().nullable(),
  maxClientes: z.number().int().positive().nullable(),
  maxVentasMes: z.number().int().positive().nullable(),
  activo: z.boolean().default(true),
});
const nuevoNegocioSchema = z.object({
  negocio: z.string().min(2).max(160),
  nombre: z.string().min(2).max(120),
  email: z.string().email().toLowerCase(),
  telefono: z.string().max(30).optional(),
  password: z.string().min(8).max(100),
  planId: z.string().uuid(),
  /** Días de prueba gratis; si se indica `meses`, el negocio nace ACTIVO con ese periodo. */
  diasPrueba: z.number().int().min(0).max(365).default(14),
  meses: z.number().int().min(1).max(36).optional(),
});
const usuarioAdminSchema = z.object({
  activo: z.boolean().optional(),
  password: z.string().min(8).max(100).optional(),
});
const planEditarSchema = planAdminSchema.partial();

/** Membresía del propio negocio. */
@Controller('membresia')
export class MembresiaController {
  constructor(private readonly svc: MembresiaService) {}

  @Get()
  resumen(@CurrentUser() u: AuthUser) {
    return this.svc.resumen(u.negocioId);
  }

  @Roles('DUENO')
  @Patch('comisiones')
  comisiones(@CurrentUser() u: AuthUser, @Body(new ZodPipe(comisionesSchema)) b: z.infer<typeof comisionesSchema>) {
    return this.svc.actualizarComisiones(u.negocioId, b);
  }

  @Roles('DUENO')
  @Patch('firmas')
  firmas(@CurrentUser() u: AuthUser, @Body(new ZodPipe(firmasConfigSchema)) b: z.infer<typeof firmasConfigSchema>) {
    return this.svc.actualizarFirmas(u.negocioId, b);
  }
}

/** Operación de la plataforma (quien vende las membresías). Protegido con x-admin-key. */
@Public()
@UseGuards(AdminKeyGuard)
@Controller('admin')
export class PlataformaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly svc: MembresiaService,
  ) {}

  @Get('negocios')
  async negocios() {
    const negocios = await this.prisma.negocio.findMany({
      include: { plan: true, usuarios: { where: { rol: 'DUENO' }, select: { nombre: true, email: true, telefono: true } } },
      orderBy: { creadoEn: 'desc' },
    });
    return Promise.all(negocios.map(async (n) => ({ ...n, uso: await this.svc.uso(n.id) })));
  }

  /** Alta de una empresa nueva con su dueño (cada empresa tiene sus propios usuarios y membresía). */
  @Post('negocios')
  async crearNegocio(@Body(new ZodPipe(nuevoNegocioSchema)) b: z.infer<typeof nuevoNegocioSchema>) {
    if (await this.prisma.usuario.findUnique({ where: { email: b.email } })) throw new ConflictException('Ya existe un usuario con ese correo');
    const plan = await this.prisma.plan.findUnique({ where: { id: b.planId } });
    if (!plan) throw new NotFoundException('Plan no encontrado');
    const vigenteHasta = new Date();
    if (b.meses) vigenteHasta.setUTCMonth(vigenteHasta.getUTCMonth() + b.meses);
    else vigenteHasta.setUTCDate(vigenteHasta.getUTCDate() + b.diasPrueba);
    const dueno = await this.prisma.usuario.create({
      data: {
        nombre: b.nombre,
        email: b.email,
        telefono: b.telefono,
        passwordHash: await argon2.hash(b.password),
        rol: 'DUENO',
        negocio: { create: { nombre: b.negocio, planId: plan.id, estado: b.meses ? 'ACTIVO' : 'PRUEBA', vigenteHasta } },
      },
      select: { negocioId: true, email: true },
    });
    return dueno;
  }

  @Get('negocios/:id/usuarios')
  async usuariosDe(@Param('id') id: string) {
    await this.existe(id);
    return this.prisma.usuario.findMany({
      where: { negocioId: id },
      select: { id: true, nombre: true, email: true, telefono: true, rol: true, activo: true, creadoEn: true },
      orderBy: [{ rol: 'asc' }, { nombre: 'asc' }],
    });
  }

  /** Reactiva/desactiva a un usuario o le restablece la contraseña (cierra sus sesiones). */
  @Patch('usuarios/:id')
  async actualizarUsuario(@Param('id') id: string, @Body(new ZodPipe(usuarioAdminSchema)) b: z.infer<typeof usuarioAdminSchema>) {
    const u = await this.prisma.usuario.findUnique({ where: { id } });
    if (!u) throw new NotFoundException('Usuario no encontrado');
    await this.prisma.usuario.update({
      where: { id },
      data: {
        ...(b.activo !== undefined ? { activo: b.activo } : {}),
        ...(b.password ? { passwordHash: await argon2.hash(b.password) } : {}),
        ...(b.password || b.activo === false ? { tokenVersion: { increment: 1 } } : {}),
      },
    });
    return { ok: true };
  }

  @Get('planes')
  planes() {
    return this.prisma.plan.findMany({ orderBy: { precioMensual: 'asc' } });
  }

  @Post('planes')
  crearPlan(@Body(new ZodPipe(planAdminSchema)) b: z.infer<typeof planAdminSchema>) {
    return this.prisma.plan.create({ data: { ...b, precioMensual: b.precioMensual } });
  }

  @Patch('planes/:id')
  async editarPlan(@Param('id') id: string, @Body(new ZodPipe(planEditarSchema)) b: z.infer<typeof planEditarSchema>) {
    if (!(await this.prisma.plan.findUnique({ where: { id } }))) throw new NotFoundException('Plan no encontrado');
    return this.prisma.plan.update({ where: { id }, data: b });
  }

  @Patch('negocios/:id')
  async actualizar(@Param('id') id: string, @Body(new ZodPipe(actualizarPlanNegocioSchema)) b: z.infer<typeof actualizarPlanNegocioSchema>) {
    await this.existe(id);
    return this.prisma.negocio.update({ where: { id }, data: b });
  }

  /** Registra un pago y extiende la vigencia N meses (desde hoy o desde el vencimiento si aún está vigente). */
  @Post('negocios/:id/pago')
  async pago(@Param('id') id: string, @Body(new ZodPipe(registrarPagoMembresiaSchema)) b: z.infer<typeof registrarPagoMembresiaSchema>) {
    const n = await this.existe(id);
    const desde = n.vigenteHasta && n.vigenteHasta > new Date() ? n.vigenteHasta : new Date();
    const hasta = new Date(desde.getTime());
    hasta.setUTCMonth(hasta.getUTCMonth() + b.meses);
    const [pago, negocio] = await this.prisma.$transaction([
      this.prisma.pagoMembresia.create({
        data: { negocioId: id, monto: dec(Math.round(b.monto * 100)), periodoDesde: desde, periodoHasta: hasta, referencia: b.referencia },
      }),
      this.prisma.negocio.update({ where: { id }, data: { vigenteHasta: hasta, estado: 'ACTIVO' } }),
    ]);
    return { pago, negocio };
  }

  private async existe(id: string) {
    const n = await this.prisma.negocio.findUnique({ where: { id } });
    if (!n) throw new NotFoundException('Negocio no encontrado');
    return n;
  }
}

import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import type { LoginInput, RegistroInput } from '@muebles/shared';
import { PrismaService } from '../prisma/prisma.service';

const DIAS_PRUEBA = 14;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private async firmar(u: { id: string; tokenVersion: number }) {
    return this.jwt.signAsync({ sub: u.id, tv: u.tokenVersion });
  }

  private async respuesta(usuarioId: string) {
    const u = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      include: { negocio: { include: { plan: true } } },
    });
    return {
      token: await this.firmar(u),
      usuario: this.perfil(u),
    };
  }

  perfil(u: {
    id: string;
    nombre: string;
    email: string;
    rol: string;
    negocio: { id: string; nombre: string; estado: string; vigenteHasta: Date | null; plan: { nombre: string } };
  }) {
    return {
      id: u.id,
      nombre: u.nombre,
      email: u.email,
      rol: u.rol,
      negocio: {
        id: u.negocio.id,
        nombre: u.negocio.nombre,
        estado: u.negocio.estado,
        vigenteHasta: u.negocio.vigenteHasta,
        plan: u.negocio.plan.nombre,
      },
    };
  }

  async registro(input: RegistroInput) {
    if (await this.prisma.usuario.findUnique({ where: { email: input.email } })) {
      throw new ConflictException('Ya existe una cuenta con ese correo');
    }
    const plan = input.planId
      ? await this.prisma.plan.findFirst({ where: { id: input.planId, activo: true } })
      : await this.prisma.plan.findFirst({ where: { activo: true }, orderBy: { precioMensual: 'asc' } });
    if (!plan) throw new ConflictException('No hay planes disponibles');

    const passwordHash = await argon2.hash(input.password);
    const vigenteHasta = new Date(Date.now() + DIAS_PRUEBA * 86_400_000);
    const usuario = await this.prisma.usuario.create({
      data: {
        nombre: input.nombre,
        email: input.email,
        passwordHash,
        rol: 'DUENO',
        negocio: { create: { nombre: input.negocio, planId: plan.id, estado: 'PRUEBA', vigenteHasta } },
      },
    });
    return this.respuesta(usuario.id);
  }

  async login(input: LoginInput) {
    const u = await this.prisma.usuario.findUnique({ where: { email: input.email }, include: { negocio: true } });
    // Mismo error para usuario inexistente y contraseña errónea.
    if (!u || !(await argon2.verify(u.passwordHash, input.password))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    if (!u.activo) throw new ForbiddenException('Tu usuario está desactivado');
    if (u.negocio.estado === 'CANCELADO') throw new ForbiddenException('Este negocio fue cancelado');
    return this.respuesta(u.id);
  }

  async me(usuarioId: string) {
    const u = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      include: { negocio: { include: { plan: true } } },
    });
    return this.perfil(u);
  }

  /** Invalida todos los tokens emitidos del usuario. */
  async cerrarSesiones(usuarioId: string) {
    await this.prisma.usuario.update({ where: { id: usuarioId }, data: { tokenVersion: { increment: 1 } } });
    return { ok: true };
  }

  async cambiarPassword(usuarioId: string, actual: string, nueva: string) {
    const u = await this.prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    if (!(await argon2.verify(u.passwordHash, actual))) throw new UnauthorizedException('Contraseña actual incorrecta');
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { passwordHash: await argon2.hash(nueva), tokenVersion: { increment: 1 } },
    });
    return this.respuesta(usuarioId);
  }
}

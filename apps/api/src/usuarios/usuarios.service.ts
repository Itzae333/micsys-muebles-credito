import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import type { ActualizarUsuarioInput, CrearUsuarioInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { MembresiaService } from '../membresia/membresia.service';
import { PrismaService } from '../prisma/prisma.service';

const select = {
  id: true,
  nombre: true,
  email: true,
  telefono: true,
  rol: true,
  activo: true,
  comisionVentaPct: true,
  comisionCobroPct: true,
  comisionVentaFija: true,
  comisionCobroFija: true,
  creadoEn: true,
} as const;

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly membresia: MembresiaService,
  ) {}

  listar(negocioId: string) {
    return this.prisma.usuario.findMany({ where: { negocioId }, select, orderBy: { nombre: 'asc' } });
  }

  /** Lista mínima para selectores (visible a todos los roles). */
  basico(negocioId: string) {
    return this.prisma.usuario.findMany({
      where: { negocioId, activo: true },
      select: { id: true, nombre: true, rol: true },
      orderBy: { nombre: 'asc' },
    });
  }

  private soloDuenoOtorga(actor: AuthUser, rol?: string) {
    if ((rol === 'DUENO' || rol === 'ADMIN') && actor.rol !== 'DUENO') {
      throw new ForbiddenException('Solo el dueño puede asignar los roles Dueño o Administrador');
    }
  }

  async crear(actor: AuthUser, input: CrearUsuarioInput) {
    this.soloDuenoOtorga(actor, input.rol);
    if (await this.prisma.usuario.findUnique({ where: { email: input.email } })) {
      throw new ConflictException('Ya existe un usuario con ese correo');
    }
    await this.membresia.assertLimite(actor.negocioId, 'usuarios');
    const { password, ...resto } = input;
    return this.prisma.usuario.create({
      data: { ...resto, negocioId: actor.negocioId, passwordHash: await argon2.hash(password) },
      select,
    });
  }

  async actualizar(actor: AuthUser, id: string, input: ActualizarUsuarioInput) {
    const u = await this.prisma.usuario.findFirst({ where: { id, negocioId: actor.negocioId } });
    if (!u) throw new NotFoundException('Usuario no encontrado');
    this.soloDuenoOtorga(actor, input.rol);
    if ((u.rol === 'DUENO' || u.rol === 'ADMIN') && actor.rol !== 'DUENO') {
      throw new ForbiddenException('Solo el dueño puede modificar a un administrador');
    }
    if (id === actor.id && (input.activo === false || (input.rol && input.rol !== u.rol))) {
      throw new ForbiddenException('No puedes desactivarte ni cambiar tu propio rol');
    }
    if (input.email && input.email !== u.email && (await this.prisma.usuario.findUnique({ where: { email: input.email } }))) {
      throw new ConflictException('Ya existe un usuario con ese correo');
    }
    if (input.activo === true && !u.activo) await this.membresia.assertLimite(actor.negocioId, 'usuarios');
    const { password, ...resto } = input;
    return this.prisma.usuario.update({
      where: { id },
      data: {
        ...resto,
        ...(password ? { passwordHash: await argon2.hash(password) } : {}),
        // Desactivar o cambiar contraseña cierra sus sesiones abiertas.
        ...(password || input.activo === false ? { tokenVersion: { increment: 1 } } : {}),
      },
      select,
    });
  }
}

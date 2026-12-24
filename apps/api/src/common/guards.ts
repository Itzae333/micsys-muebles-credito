import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { Rol } from '@muebles/shared';
import { IS_PUBLIC, ROLES_KEY } from './decorators';
import type { AuthUser } from './auth-user';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }
  canActivate(ctx: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;
    return super.canActivate(ctx);
  }
  handleRequest<T>(err: unknown, user: T): T {
    if (err || !user) throw new UnauthorizedException('Sesión inválida o expirada');
    return user;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const user: AuthUser | undefined = ctx.switchToHttp().getRequest().user;
    if (!user || !roles.includes(user.rol)) throw new ForbiddenException('No tienes permiso para esta acción');
    return true;
  }
}

/** Si la membresía venció o fue suspendida, el negocio queda en solo lectura. */
@Injectable()
export class MembresiaGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;
    const req = ctx.switchToHttp().getRequest();
    if (req.method === 'GET') return true;
    const user: AuthUser | undefined = req.user;
    if (user && !user.membresiaVigente) {
      throw new HttpException(
        'Tu membresía no está vigente. El negocio está en modo solo lectura hasta renovar.',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    return true;
  }
}

/** Protege las rutas de administración de la plataforma con ADMIN_KEY. */
@Injectable()
export class AdminKeyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const key = process.env.ADMIN_KEY;
    if (!key || key.length < 12) throw new ServiceUnavailableException('ADMIN_KEY no configurada');
    const sent = ctx.switchToHttp().getRequest().headers['x-admin-key'];
    if (sent !== key) throw new UnauthorizedException('Llave de administración inválida');
    return true;
  }
}

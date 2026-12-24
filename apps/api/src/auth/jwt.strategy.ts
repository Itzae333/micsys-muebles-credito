import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Rol } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  tv: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    const u = await this.prisma.usuario.findUnique({
      where: { id: payload.sub },
      include: { negocio: true },
    });
    if (!u || !u.activo || u.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('Sesión inválida');
    }
    const n = u.negocio;
    const vigente =
      (n.estado === 'ACTIVO' || n.estado === 'PRUEBA') && (!n.vigenteHasta || n.vigenteHasta > new Date());
    return {
      id: u.id,
      negocioId: u.negocioId,
      nombre: u.nombre,
      email: u.email,
      rol: u.rol as Rol,
      membresiaVigente: vigente,
    };
  }
}

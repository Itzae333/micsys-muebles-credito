import { Body, Controller, Get, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { loginSchema, registroSchema } from '@muebles/shared';
import type { LoginInput, RegistroInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Public } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

const cambiarPasswordSchema = z.object({ actual: z.string().min(1), nueva: z.string().min(8).max(100) });

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  /** Planes visibles en la pantalla de registro. */
  @Public()
  @Get('planes')
  planes() {
    return this.prisma.plan.findMany({ where: { activo: true }, orderBy: { precioMensual: 'asc' } });
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/registro')
  registro(@Body(new ZodPipe(registroSchema)) body: RegistroInput) {
    return this.auth.registro(body);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/login')
  login(@Body(new ZodPipe(loginSchema)) body: LoginInput) {
    return this.auth.login(body);
  }

  @Get('auth/me')
  me(@CurrentUser() u: AuthUser) {
    return this.auth.me(u.id);
  }

  @Post('auth/cerrar-sesiones')
  cerrar(@CurrentUser() u: AuthUser) {
    return this.auth.cerrarSesiones(u.id);
  }

  @Post('auth/cambiar-password')
  cambiar(@CurrentUser() u: AuthUser, @Body(new ZodPipe(cambiarPasswordSchema)) b: z.infer<typeof cambiarPasswordSchema>) {
    return this.auth.cambiarPassword(u.id, b.actual, b.nueva);
  }
}

import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { esAdmin } from '@muebles/shared';
import type { AuthUser } from './auth-user';

/** Campos de costo/margen: solo los ve el dueño o el administrador. */
const CAMPOS_COSTO = new Set(['costo', 'costoTotal']);

function quitar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(quitar);
  // Solo objetos "planos": las fechas y los Decimal de Prisma se dejan intactos.
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (!CAMPOS_COSTO.has(k)) o[k] = quitar(x);
    return o;
  }
  return v;
}

/**
 * Red de seguridad central: ningún endpoint devuelve el costo de la mercancía a vendedores ni cobradores,
 * aunque un select/include futuro lo traiga por error. El dueño y el administrador lo ven completo.
 */
@Injectable()
export class OcultarCostoInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const u = ctx.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!u || esAdmin(u.rol)) return next.handle();
    return next.handle().pipe(map(quitar));
  }
}

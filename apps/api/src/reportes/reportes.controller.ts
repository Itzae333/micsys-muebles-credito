import { Controller, Get, Query } from '@nestjs/common';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { hoyMx, parseDia } from '../common/tiempo';
import { ReportesService } from './reportes.service';

function rango(desde?: string, hasta?: string) {
  const hoy = hoyMx();
  const h = parseDia(hasta) ?? hoy;
  const d = parseDia(desde) ?? new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), 1));
  return d <= h ? { desde: d, hasta: h } : { desde: h, hasta: d };
}

@Roles('DUENO', 'ADMIN')
@Controller('reportes')
export class ReportesController {
  constructor(private readonly svc: ReportesService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() u: AuthUser, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const r = rango(desde, hasta);
    return this.svc.dashboard(u, r.desde, r.hasta);
  }

  @Get('cartera')
  cartera(@CurrentUser() u: AuthUser) {
    return this.svc.cartera(u);
  }

  @Get('cobrado-por-persona')
  cobrado(@CurrentUser() u: AuthUser, @Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    const r = rango(desde, hasta);
    return this.svc.cobradoPorPersona(u, r.desde, r.hasta);
  }
}

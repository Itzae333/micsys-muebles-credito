import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { anularAbonoSchema, crearRendicionSchema, registrarAbonoSchema, registrarAbonosLoteSchema } from '@muebles/shared';
import type { CrearRendicionInput, RegistrarAbonoInput } from '@muebles/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { parseDia, rangoMx } from '../common/tiempo';
import { ZodPipe } from '../common/zod.pipe';
import { AbonosService } from './abonos.service';
import { CobranzaService } from './cobranza.service';
import { RendicionesService } from './rendiciones.service';

@Controller()
export class CobranzaController {
  constructor(
    private readonly abonos: AbonosService,
    private readonly cobranza: CobranzaService,
    private readonly rendiciones: RendicionesService,
  ) {}

  // ─── Ruta del cobrador
  @Roles('DUENO', 'ADMIN', 'COBRADOR', 'VENDEDOR_COBRADOR')
  @Get('cobranza/ruta')
  ruta(@CurrentUser() u: AuthUser, @Query('cobradorId') cobradorId?: string, @Query('rutaId') rutaId?: string, @Query('fecha') fecha?: string) {
    return this.cobranza.ruta(u, { cobradorId, rutaId, fecha: parseDia(fecha) });
  }

  @Roles('DUENO', 'ADMIN', 'COBRADOR', 'VENDEDOR_COBRADOR', 'VENDEDOR')
  @Get('cobranza/mi-dia')
  miDia(@CurrentUser() u: AuthUser) {
    return this.cobranza.miDia(u);
  }

  // ─── Abonos
  @Roles('DUENO', 'ADMIN', 'COBRADOR', 'VENDEDOR_COBRADOR')
  @Post('abonos')
  registrar(@CurrentUser() u: AuthUser, @Body(new ZodPipe(registrarAbonoSchema)) b: RegistrarAbonoInput) {
    return this.abonos.registrar(u, b);
  }

  @Roles('DUENO', 'ADMIN', 'COBRADOR', 'VENDEDOR_COBRADOR')
  @Post('abonos/lote')
  lote(@CurrentUser() u: AuthUser, @Body(new ZodPipe(registrarAbonosLoteSchema)) b: z.infer<typeof registrarAbonosLoteSchema>) {
    return this.abonos.registrarLote(u, b.abonos);
  }

  @Get('abonos')
  listar(
    @CurrentUser() u: AuthUser,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('cobradorId') cobradorId?: string,
    @Query('ventaId') ventaId?: string,
    @Query('anulados') anulados?: string,
  ) {
    const d = parseDia(desde);
    const h = parseDia(hasta);
    const rango = d || h ? rangoMx(d ?? new Date(0), h ?? new Date(Date.UTC(2100, 0, 1))) : undefined;
    return this.abonos.listar(u, {
      desde: d ? rango?.inicio : undefined,
      hasta: h ? rango?.fin : undefined,
      cobradorId,
      ventaId,
      incluirAnulados: anulados === '1',
    });
  }

  @Get('abonos/:id/recibo')
  recibo(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.abonos.recibo(u, id);
  }

  @Roles('DUENO', 'ADMIN')
  @Post('abonos/:id/anular')
  anular(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(anularAbonoSchema)) b: z.infer<typeof anularAbonoSchema>) {
    return this.abonos.anular(u, id, b.motivo);
  }

  // ─── Rendiciones (corte)
  @Get('rendiciones/pendientes')
  pendientes(@CurrentUser() u: AuthUser) {
    return this.rendiciones.pendientes(u);
  }

  @Get('rendiciones')
  listarRendiciones(@CurrentUser() u: AuthUser, @Query('cobradorId') cobradorId?: string) {
    return this.rendiciones.listar(u, { cobradorId });
  }

  @Get('rendiciones/:id')
  detalleRendicion(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.rendiciones.detalle(u, id);
  }

  @Roles('DUENO', 'ADMIN')
  @Post('rendiciones')
  crearRendicion(@CurrentUser() u: AuthUser, @Body(new ZodPipe(crearRendicionSchema)) b: CrearRendicionInput) {
    return this.rendiciones.crear(u, b);
  }
}

import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { crearGastoSchema, revisarGastoSchema } from '@muebles/shared';
import type { CrearGastoInput, RevisarGastoInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { parseDia } from '../common/tiempo';
import { ZodPipe } from '../common/zod.pipe';
import { GastosService } from './gastos.service';

@Controller('gastos')
export class GastosController {
  constructor(private readonly svc: GastosService) {}

  @Get()
  listar(
    @CurrentUser() u: AuthUser,
    @Query('estado') estado?: string,
    @Query('usuarioId') usuarioId?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.svc.listar(u, { estado, usuarioId, desde: parseDia(desde), hasta: parseDia(hasta) });
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'COBRADOR', 'VENDEDOR_COBRADOR')
  @Post()
  crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(crearGastoSchema)) b: CrearGastoInput) {
    return this.svc.crear(u, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Post(':id/revisar')
  revisar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(revisarGastoSchema)) b: RevisarGastoInput) {
    return this.svc.revisar(u, id, b);
  }

  /** Quien lo registró puede borrarlo mientras siga pendiente; el administrador también. */
  @Post(':id/eliminar')
  eliminar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.eliminar(u, id);
  }
}

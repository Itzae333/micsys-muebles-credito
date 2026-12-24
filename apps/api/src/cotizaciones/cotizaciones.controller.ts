import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { convertirCotizacionSchema, crearCotizacionSchema } from '@muebles/shared';
import type { ConvertirCotizacionInput, CrearCotizacionInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { CotizacionesService } from './cotizaciones.service';

@Controller('cotizaciones')
export class CotizacionesController {
  constructor(private readonly svc: CotizacionesService) {}

  @Get()
  listar(@CurrentUser() u: AuthUser, @Query('estado') estado?: string, @Query('q') q?: string) {
    return this.svc.listar(u, { estado, q });
  }

  @Get(':id')
  uno(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.obtener(u, id);
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR')
  @Post()
  crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(crearCotizacionSchema)) b: CrearCotizacionInput) {
    return this.svc.crear(u, b);
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR')
  @Post(':id/convertir')
  convertir(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(convertirCotizacionSchema)) b: ConvertirCotizacionInput,
  ) {
    return this.svc.convertir(u, id, b);
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR')
  @Post(':id/cancelar')
  cancelar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.cancelar(u, id);
  }
}

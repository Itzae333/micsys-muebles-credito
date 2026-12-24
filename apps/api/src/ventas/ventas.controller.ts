import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { cancelarVentaSchema, crearVentaSchema, entregarVentaSchema, firmarVentaSchema } from '@muebles/shared';
import type { CancelarVentaInput, CrearVentaInput, EntregarVentaInput, FirmarVentaInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { VentasService } from './ventas.service';

@Controller('ventas')
export class VentasController {
  constructor(private readonly svc: VentasService) {}

  @Get()
  listar(
    @CurrentUser() u: AuthUser,
    @Query('estado') estado?: string,
    @Query('q') q?: string,
    @Query('clienteId') clienteId?: string,
    @Query('vendedorId') vendedorId?: string,
    @Query('cobradorId') cobradorId?: string,
    @Query('rutaId') rutaId?: string,
    @Query('entrega') entrega?: string,
  ) {
    return this.svc.listar(u, { estado, q, clienteId, vendedorId, cobradorId, rutaId, entrega });
  }

  @Get(':id')
  uno(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.obtener(u, id);
  }

  @Roles('DUENO', 'ADMIN', 'VENDEDOR', 'VENDEDOR_COBRADOR')
  @Post()
  crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(crearVentaSchema)) b: CrearVentaInput) {
    return this.svc.crear(u, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Post(':id/cancelar')
  cancelar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(cancelarVentaSchema)) b: CancelarVentaInput,
  ) {
    return this.svc.cancelar(u, id, b);
  }

  @Post(':id/entregar')
  entregar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(entregarVentaSchema)) b: EntregarVentaInput,
  ) {
    return this.svc.entregar(u, id, b);
  }

  @Post(':id/firmar')
  firmar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(firmarVentaSchema)) b: FirmarVentaInput,
  ) {
    return this.svc.firmar(u, id, b);
  }
}

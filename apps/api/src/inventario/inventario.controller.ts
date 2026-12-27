import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  actualizarCompraSchema,
  ajusteInventarioSchema,
  crearCompraSchema,
  entradaDirectaSchema,
  recibirCompraSchema,
} from '@muebles/shared';
import type { AjusteInventarioInput, CrearCompraInput, EntradaDirectaInput, RecibirCompraInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { parseDia, rangoMx } from '../common/tiempo';
import { ZodPipe } from '../common/zod.pipe';
import { InventarioService } from './inventario.service';

/** Todo el inventario (surtido, entradas, ajustes y bitácora) es del dueño y el administrador. */
@Controller('inventario')
export class InventarioController {
  constructor(private readonly svc: InventarioService) {}

  @Roles('DUENO', 'ADMIN')
  @Get('sugerido')
  sugerido(@CurrentUser() u: AuthUser, @Query('umbral', new ParseIntPipe({ optional: true })) umbral?: number) {
    return this.svc.sugerido(u, umbral);
  }

  @Roles('DUENO', 'ADMIN')
  @Get('movimientos')
  movimientos(
    @CurrentUser() u: AuthUser,
    @Query('productoId') productoId?: string,
    @Query('tipo') tipo?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    const d = parseDia(desde);
    const h = parseDia(hasta);
    const rango = d || h ? rangoMx(d ?? new Date(0), h ?? new Date(Date.UTC(2100, 0, 1))) : undefined;
    return this.svc.movimientos(u, { productoId, tipo, desde: d ? rango?.inicio : undefined, hasta: h ? rango?.fin : undefined });
  }

  @Roles('DUENO', 'ADMIN')
  @Post('entrada')
  entrada(@CurrentUser() u: AuthUser, @Body(new ZodPipe(entradaDirectaSchema)) b: EntradaDirectaInput) {
    return this.svc.entradaDirecta(u, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Post('ajuste')
  ajuste(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ajusteInventarioSchema)) b: AjusteInventarioInput) {
    return this.svc.ajustar(u, b);
  }
}

@Controller('compras')
export class ComprasController {
  constructor(private readonly svc: InventarioService) {}

  @Roles('DUENO', 'ADMIN')
  @Get()
  listar(@CurrentUser() u: AuthUser) {
    return this.svc.listar(u);
  }

  @Roles('DUENO', 'ADMIN')
  @Post()
  crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(crearCompraSchema)) b: CrearCompraInput) {
    return this.svc.crearCompra(u, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Get(':id')
  obtener(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.obtener(u, id);
  }

  @Roles('DUENO', 'ADMIN')
  @Patch(':id')
  actualizar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(actualizarCompraSchema)) b: Partial<CrearCompraInput>) {
    return this.svc.actualizar(u, id, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Post(':id/recibir')
  recibir(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(recibirCompraSchema)) b: RecibirCompraInput) {
    return this.svc.recibir(u, id, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Post(':id/cancelar')
  cancelar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.cancelar(u, id);
  }
}

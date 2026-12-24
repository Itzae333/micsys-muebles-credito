import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { actualizarUsuarioSchema, crearUsuarioSchema } from '@muebles/shared';
import type { ActualizarUsuarioInput, CrearUsuarioInput } from '@muebles/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly svc: UsuariosService) {}

  @Get('basico')
  basico(@CurrentUser() u: AuthUser) {
    return this.svc.basico(u.negocioId);
  }

  @Roles('DUENO', 'ADMIN')
  @Get()
  listar(@CurrentUser() u: AuthUser) {
    return this.svc.listar(u.negocioId);
  }

  @Roles('DUENO', 'ADMIN')
  @Post()
  crear(@CurrentUser() u: AuthUser, @Body(new ZodPipe(crearUsuarioSchema)) b: CrearUsuarioInput) {
    return this.svc.crear(u, b);
  }

  @Roles('DUENO', 'ADMIN')
  @Patch(':id')
  actualizar(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(actualizarUsuarioSchema)) b: ActualizarUsuarioInput,
  ) {
    return this.svc.actualizar(u, id, b);
  }
}

import { Module } from '@nestjs/common';
import { ComprasController, InventarioController } from './inventario.controller';
import { InventarioService } from './inventario.service';

@Module({ controllers: [InventarioController, ComprasController], providers: [InventarioService] })
export class InventarioModule {}

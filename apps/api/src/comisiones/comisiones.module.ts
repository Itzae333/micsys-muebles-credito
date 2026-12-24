import { Module } from '@nestjs/common';
import { ComisionesController } from './comisiones.controller';

@Module({ controllers: [ComisionesController] })
export class ComisionesModule {}

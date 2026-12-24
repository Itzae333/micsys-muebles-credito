import { Module } from '@nestjs/common';
import { VentasModule } from '../ventas/ventas.module';
import { CotizacionesController } from './cotizaciones.controller';
import { CotizacionesService } from './cotizaciones.service';

@Module({ imports: [VentasModule], controllers: [CotizacionesController], providers: [CotizacionesService] })
export class CotizacionesModule {}

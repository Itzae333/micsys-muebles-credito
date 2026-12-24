import { Module } from '@nestjs/common';
import { AbonosService } from './abonos.service';
import { CobranzaController } from './cobranza.controller';
import { CobranzaService } from './cobranza.service';
import { RendicionesService } from './rendiciones.service';

@Module({
  controllers: [CobranzaController],
  providers: [AbonosService, CobranzaService, RendicionesService],
})
export class CobranzaModule {}

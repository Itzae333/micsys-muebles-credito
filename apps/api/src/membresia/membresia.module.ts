import { Global, Module } from '@nestjs/common';
import { MembresiaController, PlataformaController } from './membresia.controller';
import { MembresiaService } from './membresia.service';

@Global()
@Module({
  controllers: [MembresiaController, PlataformaController],
  providers: [MembresiaService],
  exports: [MembresiaService],
})
export class MembresiaModule {}

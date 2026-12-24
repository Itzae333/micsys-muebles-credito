import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { ClientesModule } from './clientes/clientes.module';
import { CobranzaModule } from './cobranza/cobranza.module';
import { ComisionesModule } from './comisiones/comisiones.module';
import { CotizacionesModule } from './cotizaciones/cotizaciones.module';
import { JwtAuthGuard, MembresiaGuard, RolesGuard } from './common/guards';
import { GastosModule } from './gastos/gastos.module';
import { HealthController } from './health/health.controller';
import { MembresiaModule } from './membresia/membresia.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductosModule } from './productos/productos.module';
import { ReportesModule } from './reportes/reportes.module';
import { RutasModule } from './rutas/rutas.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { VentasModule } from './ventas/ventas.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    MembresiaModule,
    AuthModule,
    UsuariosModule,
    ProductosModule,
    ClientesModule,
    RutasModule,
    VentasModule,
    CotizacionesModule,
    CobranzaModule,
    ComisionesModule,
    GastosModule,
    ReportesModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: MembresiaGuard },
  ],
})
export class AppModule {}

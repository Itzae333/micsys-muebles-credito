import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Las firmas en pantalla (PNG en base64) y los lotes offline superan el límite por defecto (100 KB).
  // Detrás del proxy de Railway: así el límite de intentos (Throttler) ve la IP real del cliente y no la del proxy.
  app.set('trust proxy', 1);
  app.useBodyParser('json', { limit: '3mb' });
  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: process.env.FRONTEND_URL ?? 'http://localhost:3000', credentials: true });
  await app.listen(process.env.PORT ?? 3001);
}

void bootstrap();

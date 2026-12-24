import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    ObserveInstrument ? { instrument: ObserveInstrument } : undefined,
  );
  // Cho phép upload ảnh/video base64 tới 30MB (Express mặc định chỉ 100KB).
  app.useBodyParser('json', { limit: '30mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '30mb' });
  // Tin cậy 1 lớp reverse proxy (Nginx) để ThrottlerGuard đọc đúng IP client từ X-Forwarded-For.
  app.set('trust proxy', 1);
  const origins = process.env.CLIENT_ORIGIN?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins && origins.length > 0 ? origins : true,
    credentials: true,
  });
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();

import 'reflect-metadata';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { mkdirSync } from 'node:fs';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { APP_CONFIG, type AppConfig } from './config/app-config';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get<AppConfig>(APP_CONFIG);
  const logger = new Logger('Bootstrap');

  app.setGlobalPrefix('api', { exclude: [{ path: '/', method: RequestMethod.GET }] });
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, stopAtFirstError: false }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter());
  app.set('trust proxy', 1);

  mkdirSync(config.uploadDir, { recursive: true });
  app.useStaticAssets(config.uploadDir, { prefix: '/api/uploads/', maxAge: '7d', index: false, dotfiles: 'deny' });

  const swagger = new DocumentBuilder()
    .setTitle('VTP API')
    .setDescription(
      'Vehicle transport & dispatch platform (POC). Sign in with POST /api/auth/login, then click **Authorize** and paste the access token.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger), {
    swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha' },
  });

  app.enableShutdownHooks();
  await app.listen(config.port, '0.0.0.0');
  logger.log(`API listening on :${config.port} (docs at /api/docs)`);
}

bootstrap().catch((err: unknown) => {
  console.error('Fatal error during API bootstrap', err);
  process.exit(1);
});

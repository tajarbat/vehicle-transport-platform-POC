import { BadRequestException, Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { diskStorage } from 'multer';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { InspectionsController } from './inspections.controller';
import { InspectionsService } from './inspections.service';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
};

@Module({
  imports: [
    VehiclesModule,
    MulterModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        storage: diskStorage({
          destination: (req, _file, cb) => {
            const id = String((req.params as Record<string, string>).id ?? '');
            if (!/^[0-9a-f-]{36}$/i.test(id)) return cb(new BadRequestException('Invalid inspection id'), '');
            const dir = join(config.uploadDir, 'inspections', id);
            mkdirSync(dir, { recursive: true });
            cb(null, dir);
          },
          filename: (_req, file, cb) => cb(null, `${randomUUID()}${EXTENSIONS[file.mimetype] ?? ''}`),
        }),
        limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 12 },
        fileFilter: (_req, file, cb) => {
          if (EXTENSIONS[file.mimetype]) cb(null, true);
          else cb(new BadRequestException(`Unsupported file type ${file.mimetype}; use JPEG, PNG, WebP or HEIC`), false);
        },
      }),
    }),
  ],
  controllers: [InspectionsController],
  providers: [InspectionsService],
})
export class InspectionsModule {}

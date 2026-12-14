import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Prisma } from '@vtp/database';
import { CONDITION_LABELS, type VehicleStatusChangedJob } from '@vtp/shared';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth.decorators';
import { pageArgs, paginated } from '../common/pagination.dto';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { VehicleStatusService } from '../vehicles/vehicle-status.service';
import type { CompleteInspectionDto, InspectionQueryDto, SaveInspectionDto } from './inspections.dto';

const INCLUDE = {
  vehicle: {
    include: {
      transportOrder: { select: { id: true, orderNumber: true, customer: { select: { name: true } } } },
      warehouse: { select: { id: true, code: true, name: true } },
      location: { select: { code: true } },
    },
  },
  inspector: { select: { id: true, firstName: true, lastName: true } },
  photos: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.VehicleInspectionInclude;

@Injectable()
export class InspectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly statuses: VehicleStatusService,
    private readonly activity: ActivityService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async list(query: InspectionQueryDto) {
    const where: Prisma.VehicleInspectionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(query.warehouseId ? { vehicle: { warehouseId: query.warehouseId } } : {}),
      ...(query.search
        ? {
            vehicle: {
              OR: [
                { vin: { contains: query.search, mode: 'insensitive' } },
                { stockNumber: { contains: query.search, mode: 'insensitive' } },
                { make: { contains: query.search, mode: 'insensitive' } },
                { model: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.vehicleInspection.findMany({
        where,
        orderBy: { startedAt: query.sortOrder },
        include: {
          vehicle: { select: { id: true, stockNumber: true, vin: true, make: true, model: true, year: true, color: true, status: true } },
          inspector: { select: { firstName: true, lastName: true } },
          _count: { select: { photos: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.vehicleInspection.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async get(id: string) {
    const inspection = await this.prisma.vehicleInspection.findUnique({ where: { id }, include: INCLUDE });
    if (!inspection) throw new NotFoundException('Inspection not found');
    return inspection;
  }

  /** Awaiting Inspection → Inspection in Progress, creating a draft inspection record. */
  async start(vehicleId: string, user: AuthUser) {
    const events: VehicleStatusChangedJob[] = [];
    const inspection = await this.prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
      if (!vehicle) throw new NotFoundException('Vehicle not found');
      if (vehicle.status !== 'AWAITING_INSPECTION') throw new BadRequestException('Vehicle is not awaiting inspection');
      const created = await tx.vehicleInspection.create({
        data: { vehicleId, kind: 'FULL', status: 'IN_PROGRESS', inspectorId: user.id, odometerKm: vehicle.odometerKm },
      });
      await this.statuses.transition(
        tx,
        vehicle,
        'INSPECTION_IN_PROGRESS',
        { userId: user.id, action: 'INSPECTION_STARTED', message: `Pre-dispatch inspection started by ${user.firstName} ${user.lastName}`, metadata: { inspectionId: created.id } },
        events,
      );
      return created;
    });
    await this.statuses.publish(events);
    return this.get(inspection.id);
  }

  /** Save a draft without completing. */
  async save(id: string, dto: SaveInspectionDto) {
    const inspection = await this.requireOpen(id);
    await this.prisma.vehicleInspection.update({ where: { id: inspection.id }, data: this.toData(dto) });
    return this.get(id);
  }

  async complete(id: string, dto: CompleteInspectionDto, user: AuthUser) {
    // class-validator merges the parent's @IsOptional, so enforce the required ratings here.
    if (!dto.exteriorCondition || !dto.interiorCondition) {
      throw new BadRequestException('Exterior and interior condition ratings are required to complete an inspection');
    }
    const events: VehicleStatusChangedJob[] = [];
    await this.prisma.$transaction(async (tx) => {
      const inspection = await tx.vehicleInspection.findUnique({ where: { id }, include: { vehicle: true } });
      if (!inspection) throw new NotFoundException('Inspection not found');
      if (inspection.status !== 'IN_PROGRESS' || inspection.kind !== 'FULL') throw new BadRequestException('Inspection is not in progress');
      const data = this.toData(dto);
      await tx.vehicleInspection.update({ where: { id }, data: { ...data, status: 'COMPLETED', completedAt: new Date(), inspectorId: user.id } });

      const damageCount = dto.damages?.length ?? (Array.isArray(inspection.damages) ? inspection.damages.length : 0);
      const missing = dto.missingAccessories?.length ?? inspection.missingAccessories.length;
      const summary = [
        `Exterior ${CONDITION_LABELS[dto.exteriorCondition].toLowerCase()}`,
        `interior ${CONDITION_LABELS[dto.interiorCondition].toLowerCase()}`,
        damageCount ? `${damageCount} damage item${damageCount > 1 ? 's' : ''} recorded` : 'no damage',
        ...(missing ? [`${missing} missing accessor${missing > 1 ? 'ies' : 'y'}`] : []),
      ].join(', ');
      await this.statuses.transition(
        tx,
        inspection.vehicle,
        'INSPECTION_COMPLETED',
        {
          userId: user.id,
          action: 'INSPECTION_COMPLETED',
          message: `Inspection completed — ${summary}`,
          metadata: { inspectionId: id },
          data: { conditionSummary: dto.exteriorCondition, ...(dto.odometerKm !== undefined ? { odometerKm: dto.odometerKm } : {}) },
        },
        events,
      );
      if (dto.markReady) {
        await this.statuses.transition(tx, inspection.vehicle, 'READY_FOR_DISPATCH', { userId: user.id, message: 'Released to dispatch after inspection' }, events);
      }
    });
    await this.statuses.publish(events);
    return this.get(id);
  }

  /** Abandon an in-progress inspection: the vehicle returns to the queue. */
  async cancel(id: string, user: AuthUser) {
    const events: VehicleStatusChangedJob[] = [];
    await this.prisma.$transaction(async (tx) => {
      const inspection = await tx.vehicleInspection.findUnique({ where: { id }, include: { vehicle: true, photos: true } });
      if (!inspection || inspection.status !== 'IN_PROGRESS') throw new BadRequestException('Only in-progress inspections can be cancelled');
      await this.statuses.transition(tx, inspection.vehicle, 'AWAITING_INSPECTION', { userId: user.id, message: 'Inspection cancelled — returned to queue' }, events);
      await tx.vehicleInspection.delete({ where: { id } });
      await Promise.all(inspection.photos.map((p) => this.removeFile(p.url)));
    });
    await this.statuses.publish(events);
    return { ok: true };
  }

  async addPhotos(id: string, files: Express.Multer.File[], caption: string | undefined, user: AuthUser) {
    if (!files?.length) throw new BadRequestException('No photos received');
    const inspection = await this.prisma.vehicleInspection.findUnique({ where: { id } });
    if (!inspection) {
      await Promise.all(files.map((f) => unlink(f.path).catch(() => undefined)));
      throw new NotFoundException('Inspection not found');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.inspectionPhoto.createMany({
        data: files.map((f) => ({
          inspectionId: id,
          url: `/uploads/inspections/${id}/${f.filename}`,
          fileName: f.originalname.slice(0, 200),
          mimeType: f.mimetype,
          sizeBytes: f.size,
          caption: caption ?? null,
          uploadedById: user.id,
        })),
      });
      await this.activity.log(tx, {
        action: 'PHOTOS_UPLOADED',
        entityType: 'INSPECTION',
        entityId: id,
        vehicleId: inspection.vehicleId,
        userId: user.id,
        message: `${files.length} inspection photo${files.length > 1 ? 's' : ''} uploaded`,
      });
    });
    return this.get(id);
  }

  async removePhoto(inspectionId: string, photoId: string) {
    const photo = await this.prisma.inspectionPhoto.findFirst({ where: { id: photoId, inspectionId } });
    if (!photo) throw new NotFoundException('Photo not found');
    await this.prisma.inspectionPhoto.delete({ where: { id: photoId } });
    await this.removeFile(photo.url);
    return { ok: true };
  }

  private async requireOpen(id: string) {
    const inspection = await this.prisma.vehicleInspection.findUnique({ where: { id } });
    if (!inspection) throw new NotFoundException('Inspection not found');
    if (inspection.status !== 'IN_PROGRESS') throw new BadRequestException('Completed inspections are read-only');
    return inspection;
  }

  private toData(dto: SaveInspectionDto): Prisma.VehicleInspectionUncheckedUpdateInput {
    return {
      ...(dto.exteriorCondition !== undefined ? { exteriorCondition: dto.exteriorCondition } : {}),
      ...(dto.interiorCondition !== undefined ? { interiorCondition: dto.interiorCondition } : {}),
      ...(dto.odometerKm !== undefined ? { odometerKm: dto.odometerKm } : {}),
      ...(dto.fuelLevelPct !== undefined ? { fuelLevelPct: dto.fuelLevelPct } : {}),
      ...(dto.keysCount !== undefined ? { keysCount: dto.keysCount } : {}),
      ...(dto.damages !== undefined ? { damages: dto.damages as unknown as Prisma.InputJsonValue } : {}),
      ...(dto.missingAccessories !== undefined ? { missingAccessories: dto.missingAccessories } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
    };
  }

  private async removeFile(url: string) {
    const relative = url.replace(/^\/uploads\//, '');
    if (relative.includes('..')) return;
    await unlink(join(this.config.uploadDir, relative)).catch(() => undefined);
  }
}

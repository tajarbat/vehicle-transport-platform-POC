import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const warehouses = await this.prisma.warehouse.findMany({
      orderBy: { code: 'asc' },
      include: {
        locations: { where: { isActive: true }, select: { id: true, zone: true, type: true, vehicle: { select: { id: true } } } },
        _count: { select: { vehicles: true } },
      },
    });
    return warehouses.map(({ locations, ...wh }) => {
      const occupied = locations.filter((l) => l.vehicle).length;
      const zones = new Map<string, { zone: string; type: string; total: number; occupied: number }>();
      for (const loc of locations) {
        const z = zones.get(loc.zone) ?? { zone: loc.zone, type: loc.type, total: 0, occupied: 0 };
        z.total += 1;
        if (loc.vehicle) z.occupied += 1;
        zones.set(loc.zone, z);
      }
      return { ...wh, capacity: locations.length, occupied, available: locations.length - occupied, zones: [...zones.values()] };
    });
  }

  /** Yard map: every slot with the vehicle currently parked in it. */
  async get(id: string) {
    const warehouse = await this.prisma.warehouse.findUnique({
      where: { id },
      include: {
        locations: {
          orderBy: [{ zone: 'asc' }, { code: 'asc' }],
          include: {
            vehicle: {
              select: { id: true, stockNumber: true, make: true, model: true, year: true, color: true, status: true, vin: true },
            },
          },
        },
      },
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }

  availableLocations(warehouseId: string) {
    return this.prisma.warehouseLocation.findMany({
      where: { warehouseId, isActive: true, vehicle: { is: null } },
      orderBy: [{ zone: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, zone: true, type: true },
    });
  }

  /** Throws unless the slot exists in the warehouse, is active and is free (or held by `exceptVehicleId`). */
  async assertLocationAvailable(db: Prisma.TransactionClient, warehouseId: string, locationId: string, exceptVehicleId?: string) {
    const location = await db.warehouseLocation.findUnique({ where: { id: locationId }, include: { vehicle: { select: { id: true, stockNumber: true } } } });
    if (!location || location.warehouseId !== warehouseId) throw new BadRequestException('Location does not belong to the selected warehouse');
    if (!location.isActive) throw new BadRequestException(`Location ${location.code} is out of service`);
    if (location.vehicle && location.vehicle.id !== exceptVehicleId) {
      throw new ConflictException(`Location ${location.code} is already occupied by ${location.vehicle.stockNumber}`);
    }
    return location;
  }
}

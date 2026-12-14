import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { VEHICLE_STATUS_LABELS, canTransition, type VehicleStatus, type VehicleStatusChangedJob } from '@vtp/shared';
import { ActivityService } from '../activity/activity.service';
import { QueueService } from '../queue/queue.service';

export interface TransitionTarget {
  id: string;
  status: VehicleStatus;
  transportOrderId: string;
}

export interface TransitionOptions {
  userId: string | null;
  message?: string;
  action?: string;
  metadata?: Prisma.InputJsonValue;
  /** Extra scalar columns updated atomically with the status. */
  data?: Prisma.VehicleUncheckedUpdateManyInput;
}

/**
 * Single choke point for vehicle status changes: validates the lifecycle graph,
 * guards against concurrent updates, writes the audit trail and collects the
 * domain events that are published once the surrounding transaction commits.
 */
@Injectable()
export class VehicleStatusService {
  constructor(
    private readonly activity: ActivityService,
    private readonly queue: QueueService,
  ) {}

  async transition(
    tx: Prisma.TransactionClient,
    vehicle: TransitionTarget,
    to: VehicleStatus,
    options: TransitionOptions,
    events: VehicleStatusChangedJob[],
  ): Promise<void> {
    const from = vehicle.status;
    if (!canTransition(from, to)) {
      throw new BadRequestException(`Invalid status change: ${VEHICLE_STATUS_LABELS[from]} → ${VEHICLE_STATUS_LABELS[to]}`);
    }
    // Optimistic concurrency: only update if nobody changed the status in the meantime.
    const result = await tx.vehicle.updateMany({
      where: { id: vehicle.id, status: from },
      data: { ...options.data, status: to },
    });
    if (result.count !== 1) {
      throw new ConflictException('Vehicle status was changed by someone else. Refresh and try again.');
    }
    await this.activity.log(tx, {
      action: options.action ?? 'STATUS_CHANGED',
      entityType: 'VEHICLE',
      entityId: vehicle.id,
      vehicleId: vehicle.id,
      transportOrderId: vehicle.transportOrderId,
      userId: options.userId,
      fromStatus: from,
      toStatus: to,
      message: options.message ?? `Status changed from ${VEHICLE_STATUS_LABELS[from]} to ${VEHICLE_STATUS_LABELS[to]}`,
      metadata: options.metadata,
    });
    vehicle.status = to;
    events.push({
      vehicleId: vehicle.id,
      fromStatus: from,
      toStatus: to,
      actorUserId: options.userId ?? undefined,
      occurredAt: new Date().toISOString(),
    });
  }

  /** Records a newly registered vehicle's initial status in the audit trail and event stream. */
  recordInitial(vehicleId: string, status: VehicleStatus, userId: string, events: VehicleStatusChangedJob[]): void {
    events.push({ vehicleId, fromStatus: null, toStatus: status, actorUserId: userId, occurredAt: new Date().toISOString() });
  }

  publish(events: VehicleStatusChangedJob[]): Promise<void> {
    return this.queue.vehicleStatusChanged(events);
  }
}

import type { RoleName } from './roles';
import type { VehicleStatus } from './vehicle-status';
import type { DispatchStatus } from './enums';

export const QUEUES = {
  NOTIFICATIONS: 'notifications',
  INVOICES: 'invoices',
} as const;
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const JOBS = {
  VEHICLE_STATUS_CHANGED: 'vehicle-status-changed',
  DISPATCH_ASSIGNED: 'dispatch-assigned',
  DISPATCH_STATUS_CHANGED: 'dispatch-status-changed',
  GENERATE_INVOICE: 'generate-invoice',
  MARK_OVERDUE_INVOICES: 'mark-overdue-invoices',
} as const;

export interface VehicleStatusChangedJob {
  vehicleId: string;
  fromStatus: VehicleStatus | null;
  toStatus: VehicleStatus;
  actorUserId?: string;
  occurredAt: string;
}

export interface DispatchAssignedJob {
  dispatchId: string;
  actorUserId?: string;
}

export interface DispatchStatusChangedJob {
  dispatchId: string;
  fromStatus: DispatchStatus;
  toStatus: DispatchStatus;
  actorUserId?: string;
}

export interface GenerateInvoiceJob {
  transportOrderId: string;
  requestedByUserId?: string;
  reason: 'DISPATCH_CREATED' | 'MANUAL';
}

/** Which roles get an in-app notification when a vehicle enters a status. */
export const STATUS_NOTIFY_ROLES: Partial<Record<VehicleStatus, readonly RoleName[]>> = {
  ARRIVED: ['WAREHOUSE_MANAGER'],
  AWAITING_INSPECTION: ['WAREHOUSE_MANAGER'],
  INSPECTION_COMPLETED: ['WAREHOUSE_MANAGER'],
  READY_FOR_DISPATCH: ['DISPATCHER', 'WAREHOUSE_MANAGER'],
  ASSIGNED_TO_DRIVER: ['WAREHOUSE_MANAGER'],
  DISPATCHED: ['WAREHOUSE_MANAGER', 'FINANCE_MANAGER'],
  DELIVERED: ['DISPATCHER', 'FINANCE_MANAGER'],
};

export const DEFAULT_JOB_OPTIONS = {
  attempts: 4,
  backoff: { type: 'exponential' as const, delay: 2_000 },
  removeOnComplete: { age: 7 * 24 * 3600, count: 1_000 },
  removeOnFail: { age: 30 * 24 * 3600 },
};

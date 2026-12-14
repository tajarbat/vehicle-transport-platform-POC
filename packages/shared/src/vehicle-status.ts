import type { RoleName } from './roles';

export const VEHICLE_STATUSES = [
  'EXPECTED',
  'ARRIVED',
  'AWAITING_INSPECTION',
  'INSPECTION_IN_PROGRESS',
  'INSPECTION_COMPLETED',
  'READY_FOR_DISPATCH',
  'ASSIGNED_TO_DRIVER',
  'DISPATCHED',
  'DELIVERED',
] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  EXPECTED: 'Expected',
  ARRIVED: 'Arrived',
  AWAITING_INSPECTION: 'Awaiting Inspection',
  INSPECTION_IN_PROGRESS: 'Inspection in Progress',
  INSPECTION_COMPLETED: 'Inspection Completed',
  READY_FOR_DISPATCH: 'Ready for Dispatch',
  ASSIGNED_TO_DRIVER: 'Assigned to Driver',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
};

/**
 * The complete lifecycle graph. Every status change in the system — manual or
 * workflow-driven — is validated against this map.
 */
export const VEHICLE_STATUS_TRANSITIONS: Record<VehicleStatus, readonly VehicleStatus[]> = {
  EXPECTED: ['ARRIVED'],
  ARRIVED: ['AWAITING_INSPECTION'],
  AWAITING_INSPECTION: ['INSPECTION_IN_PROGRESS'],
  INSPECTION_IN_PROGRESS: ['INSPECTION_COMPLETED', 'AWAITING_INSPECTION'],
  INSPECTION_COMPLETED: ['READY_FOR_DISPATCH', 'AWAITING_INSPECTION'],
  READY_FOR_DISPATCH: ['ASSIGNED_TO_DRIVER', 'AWAITING_INSPECTION'],
  ASSIGNED_TO_DRIVER: ['DISPATCHED', 'READY_FOR_DISPATCH'],
  DISPATCHED: ['DELIVERED'],
  DELIVERED: [],
};

/**
 * Target statuses that may only be reached through a dedicated workflow
 * (inspection form, dispatch board, …) rather than the generic status action.
 */
export const WORKFLOW_ONLY_STATUSES: Partial<Record<VehicleStatus, string>> = {
  ARRIVED: 'Use “Receive vehicle” to record arrival and assign a yard location.',
  INSPECTION_IN_PROGRESS: 'Start the inspection from the Inspections module.',
  INSPECTION_COMPLETED: 'Complete the inspection form to finish the inspection.',
  ASSIGNED_TO_DRIVER: 'Assign the vehicle to a driver from the Dispatch board.',
  DISPATCHED: 'Mark the dispatch as departed from the Dispatch module.',
  DELIVERED: 'Mark the dispatch as delivered from the Dispatch module.',
};

/** Roles permitted to perform each manual (non-workflow) status change. */
export const MANUAL_STATUS_ROLES: Partial<Record<VehicleStatus, readonly RoleName[]>> = {
  AWAITING_INSPECTION: ['ADMIN', 'WAREHOUSE_MANAGER'],
  READY_FOR_DISPATCH: ['ADMIN', 'WAREHOUSE_MANAGER'],
};

export function canTransition(from: VehicleStatus, to: VehicleStatus): boolean {
  return VEHICLE_STATUS_TRANSITIONS[from].includes(to);
}

/** Statuses that count as physically on a warehouse lot. */
export const IN_YARD_STATUSES: readonly VehicleStatus[] = [
  'ARRIVED',
  'AWAITING_INSPECTION',
  'INSPECTION_IN_PROGRESS',
  'INSPECTION_COMPLETED',
  'READY_FOR_DISPATCH',
  'ASSIGNED_TO_DRIVER',
];

export type StatusTone = 'neutral' | 'info' | 'warning' | 'progress' | 'success' | 'accent' | 'danger';

export const VEHICLE_STATUS_TONE: Record<VehicleStatus, StatusTone> = {
  EXPECTED: 'neutral',
  ARRIVED: 'info',
  AWAITING_INSPECTION: 'warning',
  INSPECTION_IN_PROGRESS: 'progress',
  INSPECTION_COMPLETED: 'info',
  READY_FOR_DISPATCH: 'success',
  ASSIGNED_TO_DRIVER: 'accent',
  DISPATCHED: 'progress',
  DELIVERED: 'neutral',
};

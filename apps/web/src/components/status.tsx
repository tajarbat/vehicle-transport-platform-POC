import {
  DISPATCH_STATUS_LABELS,
  DISPATCH_STATUS_TONE,
  DRIVER_STATUS_LABELS,
  DRIVER_STATUS_TONE,
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_TONE,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_TONE,
  type DispatchStatus,
  type DriverStatus,
  type InvoiceStatus,
  type OrderStatus,
  type VehicleStatus,
} from '@vtp/shared';
import { Badge } from './ui';

export function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  return <Badge tone={VEHICLE_STATUS_TONE[status]}>{VEHICLE_STATUS_LABELS[status]}</Badge>;
}

export function DispatchStatusBadge({ status }: { status: DispatchStatus }) {
  return <Badge tone={DISPATCH_STATUS_TONE[status]}>{DISPATCH_STATUS_LABELS[status]}</Badge>;
}

export function DriverStatusBadge({ status }: { status: DriverStatus }) {
  return <Badge tone={DRIVER_STATUS_TONE[status]}>{DRIVER_STATUS_LABELS[status]}</Badge>;
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <Badge tone={INVOICE_STATUS_TONE[status]}>{INVOICE_STATUS_LABELS[status]}</Badge>;
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_STATUS_TONE[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

const INSPECTION_STATE = {
  NOT_ARRIVED: { label: 'Not arrived', tone: 'neutral' },
  PENDING: { label: 'Pending', tone: 'warning' },
  IN_PROGRESS: { label: 'In progress', tone: 'progress' },
  COMPLETED: { label: 'Passed', tone: 'success' },
} as const;

export function InspectionStateBadge({ state }: { state: keyof typeof INSPECTION_STATE }) {
  const s = INSPECTION_STATE[state];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

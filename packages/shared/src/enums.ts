import type { StatusTone } from './vehicle-status';

export const INSPECTION_KINDS = ['ARRIVAL', 'FULL'] as const;
export type InspectionKind = (typeof INSPECTION_KINDS)[number];
export const INSPECTION_KIND_LABELS: Record<InspectionKind, string> = {
  ARRIVAL: 'Arrival walk-around',
  FULL: 'Pre-dispatch inspection',
};

export const INSPECTION_STATUSES = ['IN_PROGRESS', 'COMPLETED'] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

export const CONDITION_RATINGS = ['EXCELLENT', 'GOOD', 'FAIR', 'POOR'] as const;
export type ConditionRating = (typeof CONDITION_RATINGS)[number];
export const CONDITION_LABELS: Record<ConditionRating, string> = {
  EXCELLENT: 'Excellent',
  GOOD: 'Good',
  FAIR: 'Fair',
  POOR: 'Poor',
};

export const DAMAGE_AREAS = [
  'Front bumper',
  'Rear bumper',
  'Hood',
  'Roof',
  'Trunk / tailgate',
  'Driver side front door',
  'Driver side rear door',
  'Passenger side front door',
  'Passenger side rear door',
  'Front fender (driver)',
  'Front fender (passenger)',
  'Rear quarter panel (driver)',
  'Rear quarter panel (passenger)',
  'Windshield',
  'Rear window',
  'Wheels / tires',
  'Mirrors',
  'Headlights / taillights',
  'Interior — seats',
  'Interior — dashboard',
  'Interior — headliner',
  'Undercarriage',
] as const;

export const DAMAGE_TYPES = ['Scratch', 'Dent', 'Chip', 'Crack', 'Scuff', 'Tear', 'Stain', 'Missing part', 'Rust'] as const;
export const DAMAGE_SEVERITIES = ['MINOR', 'MODERATE', 'MAJOR'] as const;
export type DamageSeverity = (typeof DAMAGE_SEVERITIES)[number];

export interface DamageEntry {
  area: string;
  type: string;
  severity: DamageSeverity;
  note?: string;
}

export const STANDARD_ACCESSORIES = [
  'Owner’s manual',
  'Spare key / fob',
  'Floor mats',
  'Spare tire',
  'Jack & lug wrench',
  'Cargo cover',
  'Charging cable (EV)',
  'Tonneau cover',
  'Wheel locks key',
] as const;

export const ORDER_STATUSES = ['BOOKED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  BOOKED: 'Booked',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
export const ORDER_STATUS_TONE: Record<OrderStatus, StatusTone> = {
  BOOKED: 'info',
  IN_PROGRESS: 'progress',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
};

export const SERVICE_TYPES = ['OPEN_CARRIER', 'ENCLOSED_CARRIER', 'EXPEDITED'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];
export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  OPEN_CARRIER: 'Open carrier',
  ENCLOSED_CARRIER: 'Enclosed carrier',
  EXPEDITED: 'Expedited',
};

export const CUSTOMER_TYPES = ['DEALERSHIP', 'AUCTION', 'RENTAL_FLEET', 'LEASING', 'MANUFACTURER', 'PRIVATE'] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];
export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  DEALERSHIP: 'Dealership',
  AUCTION: 'Auction house',
  RENTAL_FLEET: 'Rental fleet',
  LEASING: 'Leasing company',
  MANUFACTURER: 'Manufacturer',
  PRIVATE: 'Private client',
};

export const LOCATION_TYPES = ['OUTDOOR', 'COVERED', 'INDOOR', 'INSPECTION_BAY'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];
export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  OUTDOOR: 'Outdoor lot',
  COVERED: 'Covered',
  INDOOR: 'Indoor',
  INSPECTION_BAY: 'Inspection bay',
};

export const DRIVER_STATUSES = ['AVAILABLE', 'ASSIGNED', 'ON_TRIP', 'OFF_DUTY'] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];
export const DRIVER_STATUS_LABELS: Record<DriverStatus, string> = {
  AVAILABLE: 'Available',
  ASSIGNED: 'Assigned',
  ON_TRIP: 'On trip',
  OFF_DUTY: 'Off duty',
};
export const DRIVER_STATUS_TONE: Record<DriverStatus, StatusTone> = {
  AVAILABLE: 'success',
  ASSIGNED: 'accent',
  ON_TRIP: 'progress',
  OFF_DUTY: 'neutral',
};

export const DISPATCH_STATUSES = ['SCHEDULED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'] as const;
export type DispatchStatus = (typeof DISPATCH_STATUSES)[number];
export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, string> = {
  SCHEDULED: 'Scheduled',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};
export const DISPATCH_STATUS_TONE: Record<DispatchStatus, StatusTone> = {
  SCHEDULED: 'accent',
  IN_TRANSIT: 'progress',
  DELIVERED: 'success',
  CANCELLED: 'neutral',
};
export const DISPATCH_TRANSITIONS: Record<DispatchStatus, readonly DispatchStatus[]> = {
  SCHEDULED: ['IN_TRANSIT', 'CANCELLED'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  ISSUED: 'Issued',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  VOID: 'Void',
};
export const INVOICE_STATUS_TONE: Record<InvoiceStatus, StatusTone> = {
  DRAFT: 'neutral',
  ISSUED: 'info',
  PARTIALLY_PAID: 'warning',
  PAID: 'success',
  OVERDUE: 'danger',
  VOID: 'neutral',
};

export const PAYMENT_METHODS = ['EFT', 'CHEQUE', 'CREDIT_CARD', 'WIRE'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  EFT: 'EFT',
  CHEQUE: 'Cheque',
  CREDIT_CARD: 'Credit card',
  WIRE: 'Wire transfer',
};

export const NOTIFICATION_TYPES = ['VEHICLE_STATUS', 'DISPATCH', 'INVOICE', 'SYSTEM'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

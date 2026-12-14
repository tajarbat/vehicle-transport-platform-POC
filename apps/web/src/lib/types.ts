import type {
  ConditionRating,
  DamageEntry,
  DispatchStatus,
  DriverStatus,
  InvoiceLineItem,
  InvoiceStatus,
  OrderStatus,
  PaymentMethod,
  ServiceType,
  VehicleStatus,
} from '@vtp/shared';
import type { ActivityItem } from '@/components/activity-feed';

export type InspectionState = 'NOT_ARRIVED' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export interface WarehouseRef {
  id: string;
  code: string;
  name: string;
}

export interface VehicleRow {
  id: string;
  stockNumber: string;
  vin: string;
  make: string;
  model: string;
  year: number;
  color: string;
  trim: string | null;
  status: VehicleStatus;
  inspectionStatus: InspectionState;
  arrivedAt: string | null;
  expectedAt: string | null;
  updatedAt: string;
  transportOrder: { id: string; orderNumber: string; deliveryCity: string; deliveryProvince: string; customer: { id: string; name: string } };
  warehouse: WarehouseRef | null;
  location: { id: string; code: string; zone: string } | null;
}

export interface Photo {
  id: string;
  url: string;
  fileName: string;
  caption: string | null;
  createdAt: string;
}

export interface Inspection {
  id: string;
  vehicleId: string;
  kind: 'ARRIVAL' | 'FULL';
  status: 'IN_PROGRESS' | 'COMPLETED';
  exteriorCondition: ConditionRating | null;
  interiorCondition: ConditionRating | null;
  odometerKm: number | null;
  fuelLevelPct: number | null;
  keysCount: number | null;
  damages: DamageEntry[];
  missingAccessories: string[];
  notes: string | null;
  startedAt: string;
  completedAt: string | null;
  photos: Photo[];
  inspector: { id: string; firstName: string; lastName: string } | null;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  type: string;
  contactName: string;
  email: string;
  phone: string;
  billingAddress: string;
  city: string;
  province: string;
  postalCode: string;
  gstNumber: string | null;
  paymentTermsDays: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  serviceType: ServiceType;
  pickupAddress: string;
  pickupCity: string;
  pickupProvince: string;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryProvince: string;
  distanceKm: number;
  ratePerVehicleCents: number;
  customerReference: string | null;
  notes: string | null;
  createdAt: string;
  requestedPickupDate: string | null;
  requestedDeliveryDate: string | null;
}

export interface VehicleDetail extends VehicleRow {
  odometerKm: number | null;
  conditionSummary: ConditionRating | null;
  intakeNotes: string | null;
  deliveredAt: string | null;
  allowedTransitions: VehicleStatus[];
  transportOrder: VehicleRow['transportOrder'] & OrderSummary & { customer: Customer; invoice: { id: string; invoiceNumber: string; status: InvoiceStatus } | null };
  inspections: Inspection[];
  dispatches: Array<{
    dispatch: {
      id: string;
      dispatchNumber: string;
      status: DispatchStatus;
      scheduledAt: string;
      destinationCity: string;
      destinationProvince: string;
      driver: { id: string; firstName: string; lastName: string; truckUnit: string; phone: string };
    };
  }>;
  activities: ActivityItem[];
}

export interface Tracking {
  progress: number;
  remainingKm: number;
  position: { lat: number; lng: number } | null;
  nearestCity: string | null;
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
}

export interface Driver {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  licenseClass: string;
  licenseExpiry: string;
  truckUnit: string;
  trailerType: string;
  capacity: number;
  homeBase: string;
  province: string;
  status: DriverStatus;
  rating: number | null;
  activeDispatch?: {
    id: string;
    dispatchNumber: string;
    status: DispatchStatus;
    originCity: string;
    destinationCity: string;
    destinationProvince: string;
    scheduledAt: string;
    estimatedArrivalAt: string | null;
    _count: { vehicles: number };
  } | null;
  deliveredLast30Days?: number;
}

export interface DispatchRow {
  id: string;
  dispatchNumber: string;
  status: DispatchStatus;
  originName: string;
  originCity: string;
  originProvince: string;
  destinationAddress: string;
  destinationCity: string;
  destinationProvince: string;
  distanceKm: number;
  scheduledAt: string;
  departedAt: string | null;
  estimatedArrivalAt: string | null;
  deliveredAt: string | null;
  driver: { id: string; firstName: string; lastName: string; truckUnit: string; trailerType?: string };
  transportOrder: { id?: string; orderNumber: string; customer: { name: string } };
  _count: { vehicles: number };
  tracking: Tracking;
}

export interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  daysOverdue: number;
  customer: { id: string; name: string; code: string };
  transportOrder: { id: string; orderNumber: string; pickupCity: string; deliveryCity: string };
}

export interface InvoiceDetail extends Omit<InvoiceRow, 'customer' | 'transportOrder'> {
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  fuelSurchargeCents: number;
  taxLabel: string;
  taxRateBps: number;
  taxCents: number;
  notes: string | null;
  generatedBy: string;
  customer: Customer;
  transportOrder: OrderSummary & { vehicles: Array<{ id: string; stockNumber: string; vin: string; year: number; make: string; model: string; status: VehicleStatus }> };
  payments: Array<{ id: string; amountCents: number; method: PaymentMethod; reference: string; receivedAt: string; notes: string | null; recordedBy: { firstName: string; lastName: string } | null }>;
}

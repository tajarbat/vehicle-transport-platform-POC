import type { ServiceType } from './enums';
import type { ProvinceCode } from './geo';

/** Sales tax applied to transportation services, by province of origin (simplified for the POC). */
export const PROVINCE_TAX: Record<ProvinceCode, { label: string; rateBps: number }> = {
  AB: { label: 'GST 5%', rateBps: 500 },
  BC: { label: 'GST 5%', rateBps: 500 },
  MB: { label: 'GST 5%', rateBps: 500 },
  SK: { label: 'GST 5%', rateBps: 500 },
  ON: { label: 'HST 13%', rateBps: 1300 },
  QC: { label: 'GST 5% + QST 9.975%', rateBps: 1498 },
  NB: { label: 'HST 15%', rateBps: 1500 },
  NL: { label: 'HST 15%', rateBps: 1500 },
  NS: { label: 'HST 14%', rateBps: 1400 },
  PE: { label: 'HST 15%', rateBps: 1500 },
};

const RATE_PER_KM_CENTS: Record<ServiceType, number> = {
  OPEN_CARRIER: 62,
  ENCLOSED_CARRIER: 98,
  EXPEDITED: 81,
};
const MINIMUM_CHARGE_CENTS: Record<ServiceType, number> = {
  OPEN_CARRIER: 35_000,
  ENCLOSED_CARRIER: 65_000,
  EXPEDITED: 49_500,
};

export const FUEL_SURCHARGE_BPS = 900; // 9%
export const STORAGE_DAILY_RATE_CENTS = 2_500; // $25 / day after free period
export const STORAGE_FREE_DAYS = 5;

/** Per-vehicle line-haul rate, rounded to the nearest $5. */
export function vehicleRateCents(serviceType: ServiceType, distanceKm: number): number {
  const raw = Math.max(MINIMUM_CHARGE_CENTS[serviceType], distanceKm * RATE_PER_KM_CENTS[serviceType]);
  return Math.round(raw / 500) * 500;
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitCents: number;
  amountCents: number;
  vehicleId?: string;
}

export interface InvoiceTotals {
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  fuelSurchargeCents: number;
  taxLabel: string;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
}

export function computeInvoiceTotals(lineItems: InvoiceLineItem[], province: ProvinceCode): InvoiceTotals {
  const subtotalCents = lineItems.reduce((sum, li) => sum + li.amountCents, 0);
  const fuelSurchargeCents = Math.round((subtotalCents * FUEL_SURCHARGE_BPS) / 10_000);
  const tax = PROVINCE_TAX[province];
  const taxCents = Math.round(((subtotalCents + fuelSurchargeCents) * tax.rateBps) / 10_000);
  return {
    lineItems,
    subtotalCents,
    fuelSurchargeCents,
    taxLabel: tax.label,
    taxRateBps: tax.rateBps,
    taxCents,
    totalCents: subtotalCents + fuelSurchargeCents + taxCents,
  };
}

export function formatCad(cents: number): string {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(cents / 100);
}

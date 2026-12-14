import type { ServiceType, VehicleStatus } from '@vtp/shared';

export const WAREHOUSES = [
  {
    code: 'YYZ',
    name: 'Toronto Terminal',
    address: '125 Intermodal Dr',
    city: 'Brampton',
    province: 'ON',
    postalCode: 'L6T 5V9',
    phone: '905-555-0142',
    zones: [
      { zone: 'A', type: 'OUTDOOR', count: 16 },
      { zone: 'B', type: 'COVERED', count: 8 },
      { zone: 'C', type: 'INDOOR', count: 4 },
      { zone: 'INS', type: 'INSPECTION_BAY', count: 2 },
    ],
  },
  {
    code: 'YUL',
    name: 'Montréal Terminal',
    address: '2200 Rue Cohen',
    city: 'Laval',
    province: 'QC',
    postalCode: 'H7L 4T2',
    phone: '450-555-0187',
    zones: [
      { zone: 'A', type: 'OUTDOOR', count: 12 },
      { zone: 'C', type: 'INDOOR', count: 4 },
      { zone: 'INS', type: 'INSPECTION_BAY', count: 1 },
    ],
  },
  {
    code: 'YYC',
    name: 'Calgary Terminal',
    address: '4800 52 St SE',
    city: 'Calgary',
    province: 'AB',
    postalCode: 'T2B 3R2',
    phone: '403-555-0119',
    zones: [
      { zone: 'A', type: 'OUTDOOR', count: 12 },
      { zone: 'B', type: 'COVERED', count: 4 },
      { zone: 'INS', type: 'INSPECTION_BAY', count: 1 },
    ],
  },
] as const;

export type WarehouseCode = (typeof WAREHOUSES)[number]['code'];

export const USERS = [
  { email: 'admin@vtp.demo', firstName: 'Alex', lastName: 'Morgan', title: 'Director of Operations', role: 'ADMIN', warehouse: null, phone: '416-555-0100' },
  { email: 'warehouse@vtp.demo', firstName: 'Priya', lastName: 'Sharma', title: 'Terminal Manager — Toronto', role: 'WAREHOUSE_MANAGER', warehouse: 'YYZ', phone: '905-555-0143' },
  { email: 'warehouse.mtl@vtp.demo', firstName: 'Luc', lastName: 'Gagnon', title: 'Terminal Manager — Montréal', role: 'WAREHOUSE_MANAGER', warehouse: 'YUL', phone: '450-555-0188' },
  { email: 'warehouse.yyc@vtp.demo', firstName: 'Ryan', lastName: 'Kowalczyk', title: 'Terminal Manager — Calgary', role: 'WAREHOUSE_MANAGER', warehouse: 'YYC', phone: '403-555-0120' },
  { email: 'dispatch@vtp.demo', firstName: 'Marc-André', lastName: 'Tremblay', title: 'Senior Dispatcher', role: 'DISPATCHER', warehouse: null, phone: '416-555-0164' },
  { email: 'finance@vtp.demo', firstName: 'Jennifer', lastName: 'Wong', title: 'Finance Manager', role: 'FINANCE_MANAGER', warehouse: null, phone: '416-555-0171' },
] as const;

export const ROLES = [
  { name: 'ADMIN', label: 'Administrator', description: 'Full access to every module, user management and system health.' },
  { name: 'WAREHOUSE_MANAGER', label: 'Warehouse Manager', description: 'Vehicle intake, yard inventory, inspections and status management.' },
  { name: 'DISPATCHER', label: 'Dispatcher', description: 'Driver assignment, dispatch scheduling and shipment tracking.' },
  { name: 'FINANCE_MANAGER', label: 'Finance Manager', description: 'Transport order billing, invoices, payments and receivables.' },
] as const;

export const CUSTOMERS = [
  { code: 'C-1001', name: 'Harbourfront Motors', type: 'DEALERSHIP', contactName: 'Daniel Okafor', email: 'logistics@harbourfrontmotors.example', phone: '416-555-0211', billingAddress: '88 Queens Quay E', city: 'Toronto', province: 'ON', postalCode: 'M5E 1T2', gstNumber: '812345671 RT0001', paymentTermsDays: 30 },
  { code: 'C-1002', name: 'Pacific Crest Auto Auction', type: 'AUCTION', contactName: 'Mei Lin Chen', email: 'transport@pacificcrest.example', phone: '604-555-0233', billingAddress: '19100 Industrial Way', city: 'Surrey', province: 'BC', postalCode: 'V3S 8B4', gstNumber: '823456782 RT0001', paymentTermsDays: 15 },
  { code: 'C-1003', name: 'Laurentian Auto Group', type: 'DEALERSHIP', contactName: 'Isabelle Côté', email: 'livraisons@laurentianauto.example', phone: '514-555-0245', billingAddress: '4500 Boul. Saint-Laurent', city: 'Montréal', province: 'QC', postalCode: 'H2T 1R2', gstNumber: '834567893 RT0001', paymentTermsDays: 15 },
  { code: 'C-1004', name: 'TransCanada Fleet Rentals', type: 'RENTAL_FLEET', contactName: 'Gurpreet Sandhu', email: 'fleet.ops@tcfleet.example', phone: '403-555-0256', billingAddress: '2000 Airport Rd NE', city: 'Calgary', province: 'AB', postalCode: 'T2E 6W5', gstNumber: '845678904 RT0001', paymentTermsDays: 45 },
  { code: 'C-1005', name: 'Prairie Sky Chevrolet Buick GMC', type: 'DEALERSHIP', contactName: 'Tyler Friesen', email: 'service@prairiesky.example', phone: '204-555-0267', billingAddress: '1450 Regent Ave W', city: 'Winnipeg', province: 'MB', postalCode: 'R2C 3B2', gstNumber: '856789015 RT0001', paymentTermsDays: 30 },
  { code: 'C-1006', name: 'Maple Leasing Corporation', type: 'LEASING', contactName: 'Sarah MacDonald', email: 'remarketing@mapleleasing.example', phone: '902-555-0278', billingAddress: '1959 Upper Water St', city: 'Halifax', province: 'NS', postalCode: 'B3J 3N2', gstNumber: '867890126 RT0001', paymentTermsDays: 30 },
  { code: 'C-1007', name: 'Rideau Valley Motors', type: 'DEALERSHIP', contactName: 'Kevin Thériault', email: 'inventory@rideauvalley.example', phone: '613-555-0289', billingAddress: '1200 Baseline Rd', city: 'Ottawa', province: 'ON', postalCode: 'K2C 0A6', gstNumber: '878901237 RT0001', paymentTermsDays: 30 },
  { code: 'C-1008', name: 'Rocky Mountain Motorsports', type: 'DEALERSHIP', contactName: 'Hannah Lethbridge', email: 'orders@rockymtnmotorsports.example', phone: '780-555-0291', billingAddress: '17520 Stony Plain Rd NW', city: 'Edmonton', province: 'AB', postalCode: 'T5S 1E5', gstNumber: '889012348 RT0001', paymentTermsDays: 30 },
  { code: 'C-1009', name: 'Northgate Auto Mall', type: 'DEALERSHIP', contactName: 'Ali Rahimi', email: 'shipping@northgateautomall.example', phone: '905-555-0302', billingAddress: '6500 Dixie Rd', city: 'Mississauga', province: 'ON', postalCode: 'L5T 1A6', gstNumber: '890123459 RT0001', paymentTermsDays: 30 },
  { code: 'C-1010', name: 'Olivia Bennett', type: 'PRIVATE', contactName: 'Olivia Bennett', email: 'o.bennett@mail.example', phone: '647-555-0313', billingAddress: '41 Roxborough St W', city: 'Toronto', province: 'ON', postalCode: 'M5R 1T9', gstNumber: null, paymentTermsDays: 0 },
] as const;

export const DRIVERS = [
  { employeeNumber: 'DRV-0101', firstName: 'Michel', lastName: 'Bouchard', phone: '514-555-0401', email: 'm.bouchard@vtp.demo', licenseClass: 'Class 1 (AB)', truckUnit: 'T-214', trailerType: '8-car open carrier', capacity: 8, homeBase: 'Calgary', province: 'AB', rating: 4.9 },
  { employeeNumber: 'DRV-0102', firstName: 'Harjit', lastName: 'Dhillon', phone: '905-555-0402', email: 'h.dhillon@vtp.demo', licenseClass: 'Class AZ (ON)', truckUnit: 'T-187', trailerType: '9-car open carrier', capacity: 9, homeBase: 'Brampton', province: 'ON', rating: 4.8 },
  { employeeNumber: 'DRV-0103', firstName: 'Sean', lastName: 'O’Brien', phone: '902-555-0403', email: 's.obrien@vtp.demo', licenseClass: 'Class 1 (NS)', truckUnit: 'T-233', trailerType: '7-car open carrier', capacity: 7, homeBase: 'Toronto', province: 'ON', rating: 4.7 },
  { employeeNumber: 'DRV-0104', firstName: 'Nathalie', lastName: 'Pelletier', phone: '450-555-0404', email: 'n.pelletier@vtp.demo', licenseClass: 'Classe 1 (QC)', truckUnit: 'T-159', trailerType: '8-car open carrier', capacity: 8, homeBase: 'Laval', province: 'QC', rating: 4.9 },
  { employeeNumber: 'DRV-0105', firstName: 'Darnell', lastName: 'Clarke', phone: '416-555-0405', email: 'd.clarke@vtp.demo', licenseClass: 'Class AZ (ON)', truckUnit: 'E-042', trailerType: '2-car enclosed', capacity: 2, homeBase: 'Toronto', province: 'ON', rating: 5.0 },
  { employeeNumber: 'DRV-0106', firstName: 'Amrit', lastName: 'Gill', phone: '403-555-0406', email: 'a.gill@vtp.demo', licenseClass: 'Class 1 (AB)', truckUnit: 'T-276', trailerType: '8-car open carrier', capacity: 8, homeBase: 'Calgary', province: 'AB', rating: 4.6 },
  { employeeNumber: 'DRV-0107', firstName: 'Kyle', lastName: 'Lavoie', phone: '613-555-0407', email: 'k.lavoie@vtp.demo', licenseClass: 'Class AZ (ON)', truckUnit: 'T-198', trailerType: '5-car wedge', capacity: 5, homeBase: 'Ottawa', province: 'ON', rating: 4.5 },
] as const;

export interface CatalogEntry {
  make: string;
  model: string;
  wmi: string;
  vds: string;
  trims: string[];
}

export const CATALOG: CatalogEntry[] = [
  { make: 'Honda', model: 'Civic', wmi: '2HG', vds: 'FE2F5', trims: ['LX', 'Sport', 'EX'] },
  { make: 'Honda', model: 'CR-V', wmi: '2HK', vds: 'RS4H7', trims: ['LX', 'EX-L', 'Touring'] },
  { make: 'Toyota', model: 'RAV4', wmi: '2T3', vds: 'W1RFV', trims: ['LE', 'XLE', 'Limited'] },
  { make: 'Toyota', model: 'Corolla', wmi: '2T1', vds: 'BURHE', trims: ['L', 'LE', 'SE'] },
  { make: 'Ford', model: 'F-150', wmi: '1FT', vds: 'FW1E5', trims: ['XLT', 'Lariat', 'Platinum'] },
  { make: 'Ford', model: 'Escape', wmi: '1FM', vds: 'CU9GD', trims: ['Active', 'ST-Line'] },
  { make: 'Chevrolet', model: 'Silverado 1500', wmi: '1GC', vds: 'UYDED', trims: ['LT', 'RST', 'LTZ'] },
  { make: 'Chevrolet', model: 'Equinox', wmi: '3GN', vds: 'AXUEG', trims: ['LS', 'LT', 'RS'] },
  { make: 'Ram', model: '1500', wmi: '3C6', vds: 'SRFFT', trims: ['Big Horn', 'Laramie'] },
  { make: 'Tesla', model: 'Model Y', wmi: '7SA', vds: 'YGDEE', trims: ['Long Range AWD', 'Performance'] },
  { make: 'Hyundai', model: 'Tucson', wmi: 'KM8', vds: 'JBCAE', trims: ['Preferred', 'Ultimate'] },
  { make: 'Kia', model: 'Telluride', wmi: '5XY', vds: 'P5DGC', trims: ['EX', 'SX', 'X-Pro'] },
  { make: 'Mazda', model: 'CX-5', wmi: 'JM3', vds: 'KFBDM', trims: ['GS', 'GT', 'Signature'] },
  { make: 'Subaru', model: 'Forester', wmi: 'JF2', vds: 'SKAGC', trims: ['Touring', 'Sport', 'Limited'] },
  { make: 'BMW', model: 'X3 xDrive30i', wmi: '5UX', vds: 'TY5C0', trims: ['Premium', 'M Sport'] },
  { make: 'Mercedes-Benz', model: 'GLC 300', wmi: 'W1N', vds: '0G8EB', trims: ['4MATIC'] },
  { make: 'Volkswagen', model: 'Jetta', wmi: '3VW', vds: 'C57BU', trims: ['Comfortline', 'Highline'] },
  { make: 'Porsche', model: '911 Carrera S', wmi: 'WP0', vds: 'AA2A9', trims: ['Coupe'] },
  { make: 'Jeep', model: 'Grand Cherokee', wmi: '1C4', vds: 'RJKBG', trims: ['Laredo', 'Limited', 'Summit'] },
  { make: 'Nissan', model: 'Rogue', wmi: '5N1', vds: 'BT3BB', trims: ['S', 'SV', 'Platinum'] },
];

export const COLORS = [
  'Crystal Black Pearl',
  'Platinum White Pearl',
  'Lunar Silver Metallic',
  'Magnetic Grey Metallic',
  'Rapid Red Metallic',
  'Deep Blue Pearl',
  'Cement Grey',
  'Glacier White',
  'Midnight Black',
  'Forest Green Metallic',
];

export interface DispatchSeed {
  driver: string; // employee number
  status: 'SCHEDULED' | 'IN_TRANSIT' | 'DELIVERED';
  /** Days relative to now when the load was booked with the driver. */
  assignedDaysAgo: number;
  departedDaysAgo?: number;
  deliveredDaysAgo?: number;
  /** For scheduled loads: days in the future. */
  scheduledInDays?: number;
}

export interface InvoiceSeed {
  status: 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';
  issuedDaysAgo: number;
  paidFraction?: number;
}

export interface OrderSeed {
  customer: string;
  service: ServiceType;
  warehouse: WarehouseCode;
  pickup: { address: string; city: string; province: string };
  delivery: { address: string; city: string; province: string };
  bookedDaysAgo: number;
  /** Days ago the vehicles arrived at the terminal (negative = expected in the future). */
  arrivedDaysAgo: number;
  customerReference?: string;
  notes?: string;
  vehicles: Array<{ catalog: number; year: number; status: VehicleStatus }>;
  dispatch?: DispatchSeed;
  invoice?: InvoiceSeed;
}

export const ORDERS: OrderSeed[] = [
  {
    customer: 'C-1001', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 24, arrivedDaysAgo: 19,
    pickup: { address: '2775 Bovaird Dr W', city: 'Brampton', province: 'ON' },
    delivery: { address: '11650 Sarcee Trail NW', city: 'Calgary', province: 'AB' },
    customerReference: 'HFM-PO-55821',
    vehicles: [
      { catalog: 0, year: 2025, status: 'DELIVERED' },
      { catalog: 1, year: 2025, status: 'DELIVERED' },
      { catalog: 1, year: 2026, status: 'DELIVERED' },
      { catalog: 0, year: 2026, status: 'DELIVERED' },
    ],
    dispatch: { driver: 'DRV-0102', status: 'DELIVERED', assignedDaysAgo: 16, departedDaysAgo: 15, deliveredDaysAgo: 10 },
    invoice: { status: 'PAID', issuedDaysAgo: 16 },
  },
  {
    customer: 'C-1003', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 48, arrivedDaysAgo: 44,
    pickup: { address: '7111 Kennedy Rd', city: 'Mississauga', province: 'ON' },
    delivery: { address: '4500 Boul. Saint-Laurent', city: 'Montréal', province: 'QC' },
    customerReference: 'LAG-77310',
    vehicles: [
      { catalog: 2, year: 2025, status: 'DELIVERED' },
      { catalog: 3, year: 2025, status: 'DELIVERED' },
      { catalog: 2, year: 2025, status: 'DELIVERED' },
    ],
    dispatch: { driver: 'DRV-0104', status: 'DELIVERED', assignedDaysAgo: 41, departedDaysAgo: 40, deliveredDaysAgo: 39 },
    invoice: { status: 'OVERDUE', issuedDaysAgo: 41, paidFraction: 0.4 },
  },
  {
    customer: 'C-1004', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 30, arrivedDaysAgo: 27,
    pickup: { address: '1800 Brimley Rd', city: 'Toronto', province: 'ON' },
    delivery: { address: '1 Airport Pkwy', city: 'Ottawa', province: 'ON' },
    customerReference: 'TCF-REPO-1182',
    vehicles: [
      { catalog: 5, year: 2024, status: 'DELIVERED' },
      { catalog: 19, year: 2024, status: 'DELIVERED' },
      { catalog: 10, year: 2024, status: 'DELIVERED' },
    ],
    dispatch: { driver: 'DRV-0107', status: 'DELIVERED', assignedDaysAgo: 25, departedDaysAgo: 24, deliveredDaysAgo: 24 },
    invoice: { status: 'PARTIALLY_PAID', issuedDaysAgo: 25, paidFraction: 0.5 },
  },
  {
    customer: 'C-1002', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 9, arrivedDaysAgo: 6,
    pickup: { address: '6500 Dixie Rd', city: 'Mississauga', province: 'ON' },
    delivery: { address: '19100 Industrial Way', city: 'Surrey', province: 'BC' },
    customerReference: 'PCA-LOT-3394',
    notes: 'Auction lane 4 — gate release codes emailed to driver.',
    vehicles: [
      { catalog: 4, year: 2023, status: 'DISPATCHED' },
      { catalog: 6, year: 2022, status: 'DISPATCHED' },
      { catalog: 8, year: 2024, status: 'DISPATCHED' },
    ],
    dispatch: { driver: 'DRV-0103', status: 'IN_TRANSIT', assignedDaysAgo: 3, departedDaysAgo: 2 },
    invoice: { status: 'ISSUED', issuedDaysAgo: 3 },
  },
  {
    customer: 'C-1008', service: 'OPEN_CARRIER', warehouse: 'YYC', bookedDaysAgo: 6, arrivedDaysAgo: 4,
    pickup: { address: '2000 Airport Rd NE', city: 'Calgary', province: 'AB' },
    delivery: { address: '17520 Stony Plain Rd NW', city: 'Edmonton', province: 'AB' },
    vehicles: [
      { catalog: 11, year: 2026, status: 'DISPATCHED' },
      { catalog: 11, year: 2026, status: 'DISPATCHED' },
      { catalog: 18, year: 2025, status: 'READY_FOR_DISPATCH' },
    ],
    dispatch: { driver: 'DRV-0106', status: 'IN_TRANSIT', assignedDaysAgo: 0.6, departedDaysAgo: 0.15 },
    invoice: { status: 'ISSUED', issuedDaysAgo: 0.6 },
  },
  {
    customer: 'C-1004', service: 'OPEN_CARRIER', warehouse: 'YYC', bookedDaysAgo: 7, arrivedDaysAgo: 5,
    pickup: { address: '2000 Airport Rd NE', city: 'Calgary', province: 'AB' },
    delivery: { address: '3880 Grant McConachie Way', city: 'Vancouver', province: 'BC' },
    customerReference: 'TCF-REBAL-2290',
    vehicles: [
      { catalog: 9, year: 2025, status: 'ASSIGNED_TO_DRIVER' },
      { catalog: 9, year: 2025, status: 'ASSIGNED_TO_DRIVER' },
      { catalog: 12, year: 2025, status: 'ASSIGNED_TO_DRIVER' },
    ],
    dispatch: { driver: 'DRV-0101', status: 'SCHEDULED', assignedDaysAgo: 0.3, scheduledInDays: 1 },
    invoice: { status: 'ISSUED', issuedDaysAgo: 0.3 },
  },
  {
    customer: 'C-1005', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 5, arrivedDaysAgo: 3,
    pickup: { address: '3100 Steeles Ave E', city: 'Toronto', province: 'ON' },
    delivery: { address: '1450 Regent Ave W', city: 'Winnipeg', province: 'MB' },
    customerReference: 'PSC-DT-4471',
    vehicles: [
      { catalog: 6, year: 2026, status: 'READY_FOR_DISPATCH' },
      { catalog: 7, year: 2026, status: 'READY_FOR_DISPATCH' },
      { catalog: 7, year: 2026, status: 'INSPECTION_COMPLETED' },
    ],
  },
  {
    customer: 'C-1007', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 3, arrivedDaysAgo: 1.2,
    pickup: { address: '2950 Lawrence Ave E', city: 'Toronto', province: 'ON' },
    delivery: { address: '1200 Baseline Rd', city: 'Ottawa', province: 'ON' },
    vehicles: [
      { catalog: 13, year: 2025, status: 'INSPECTION_IN_PROGRESS' },
      { catalog: 15, year: 2024, status: 'AWAITING_INSPECTION' },
      { catalog: 14, year: 2025, status: 'AWAITING_INSPECTION' },
    ],
  },
  {
    customer: 'C-1009', service: 'OPEN_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 2, arrivedDaysAgo: 0.15,
    pickup: { address: '6500 Dixie Rd', city: 'Mississauga', province: 'ON' },
    delivery: { address: '10220 104 Ave NW', city: 'Edmonton', province: 'AB' },
    customerReference: 'NAM-TRF-0912',
    vehicles: [
      { catalog: 16, year: 2025, status: 'ARRIVED' },
      { catalog: 3, year: 2026, status: 'ARRIVED' },
      { catalog: 19, year: 2026, status: 'EXPECTED' },
    ],
  },
  {
    customer: 'C-1006', service: 'OPEN_CARRIER', warehouse: 'YUL', bookedDaysAgo: 6, arrivedDaysAgo: 3.5,
    pickup: { address: '3500 Boul. Industriel', city: 'Laval', province: 'QC' },
    delivery: { address: '1959 Upper Water St', city: 'Halifax', province: 'NS' },
    customerReference: 'MLC-OFFLEASE-118',
    vehicles: [
      { catalog: 2, year: 2023, status: 'READY_FOR_DISPATCH' },
      { catalog: 12, year: 2023, status: 'READY_FOR_DISPATCH' },
      { catalog: 10, year: 2022, status: 'AWAITING_INSPECTION' },
    ],
  },
  {
    customer: 'C-1003', service: 'OPEN_CARRIER', warehouse: 'YUL', bookedDaysAgo: 3, arrivedDaysAgo: 1.5,
    pickup: { address: '3500 Boul. Industriel', city: 'Laval', province: 'QC' },
    delivery: { address: '2600 Boul. Laurier', city: 'Québec City', province: 'QC' },
    vehicles: [
      { catalog: 0, year: 2026, status: 'READY_FOR_DISPATCH' },
      { catalog: 1, year: 2026, status: 'AWAITING_INSPECTION' },
      { catalog: 2, year: 2026, status: 'ARRIVED' },
    ],
  },
  {
    customer: 'C-1010', service: 'ENCLOSED_CARRIER', warehouse: 'YYZ', bookedDaysAgo: 2, arrivedDaysAgo: -1,
    pickup: { address: '41 Roxborough St W', city: 'Toronto', province: 'ON' },
    delivery: { address: '5640 Spring Garden Rd', city: 'Halifax', province: 'NS' },
    notes: 'Enclosed transport, soft straps only. Customer relocating — call 30 min before arrival.',
    vehicles: [{ catalog: 17, year: 2024, status: 'EXPECTED' }],
  },
  {
    customer: 'C-1001', service: 'EXPEDITED', warehouse: 'YYZ', bookedDaysAgo: 1, arrivedDaysAgo: -2,
    pickup: { address: '1 Toyota Way', city: 'Brampton', province: 'ON' },
    delivery: { address: '11650 Sarcee Trail NW', city: 'Calgary', province: 'AB' },
    customerReference: 'HFM-PO-56004',
    vehicles: [
      { catalog: 2, year: 2026, status: 'EXPECTED' },
      { catalog: 3, year: 2026, status: 'EXPECTED' },
    ],
  },
];

export const DAMAGE_SAMPLES = [
  { area: 'Front bumper', type: 'Scratch', severity: 'MINOR', note: '5 cm clear-coat scratch, lower lip' },
  { area: 'Driver side rear door', type: 'Dent', severity: 'MINOR', note: 'Small door ding, no paint break' },
  { area: 'Wheels / tires', type: 'Scuff', severity: 'MINOR', note: 'Curb rash on front-left alloy' },
  { area: 'Windshield', type: 'Chip', severity: 'MODERATE', note: 'Stone chip, passenger side, outside wiper sweep' },
  { area: 'Rear bumper', type: 'Scuff', severity: 'MINOR', note: 'Loading scuff on top surface' },
  { area: 'Interior — seats', type: 'Stain', severity: 'MINOR', note: 'Light stain rear bench' },
] as const;

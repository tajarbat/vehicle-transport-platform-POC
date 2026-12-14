import {
  Activity,
  BadgeDollarSign,
  Building2,
  ClipboardCheck,
  FileText,
  Gauge,
  LayoutDashboard,
  ListChecks,
  MapPinned,
  PackagePlus,
  Route,
  Server,
  Truck,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import type { RoleName } from '@vtp/shared';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match child routes as active (default true). */
  exact?: boolean;
}
export interface NavSection {
  title: string;
  items: NavItem[];
}

const WAREHOUSE: NavSection = {
  title: 'Terminal operations',
  items: [
    { href: '/warehouse', label: 'Overview', icon: LayoutDashboard, exact: true },
    { href: '/warehouse/intake', label: 'Vehicle intake', icon: PackagePlus },
    { href: '/warehouse/inventory', label: 'Inventory', icon: Warehouse },
    { href: '/warehouse/inspections', label: 'Inspections', icon: ClipboardCheck },
    { href: '/warehouse/yard', label: 'Yard map', icon: MapPinned },
  ],
};

const DISPATCH: NavSection = {
  title: 'Dispatch',
  items: [
    { href: '/dispatch', label: 'Dispatch board', icon: Route, exact: true },
    { href: '/dispatch/new', label: 'Assign load', icon: ListChecks },
  ],
};

const FINANCE: NavSection = {
  title: 'Finance',
  items: [
    { href: '/finance', label: 'Billing & invoices', icon: Gauge, exact: true },
    { href: '/finance/orders', label: 'Order billing', icon: BadgeDollarSign },
  ],
};

const ADMIN: NavSection = {
  title: 'Administration',
  items: [
    { href: '/admin', label: 'Control centre', icon: LayoutDashboard, exact: true },
  ],
};

export const NAVIGATION: Record<RoleName, NavSection[]> = {
  ADMIN: [ADMIN, WAREHOUSE, DISPATCH, FINANCE],
  WAREHOUSE_MANAGER: [WAREHOUSE],
  DISPATCHER: [DISPATCH],
  FINANCE_MANAGER: [FINANCE],
};

/**
 * Route-level access. Section pages belong to their role; record detail pages that
 * other roles reach through links (vehicles, dispatches, orders) are viewable by all
 * signed-in users — the API still enforces every write.
 */
const SHARED_DETAIL = [/^\/warehouse\/inventory\/[^/]+$/, /^\/dispatch\/(?!new$|loads$|drivers$)[^/]+$/, /^\/finance\/orders\/[^/]+$/];
const SECTION_ROLES: Array<[string, RoleName[]]> = [
  ['/admin', ['ADMIN']],
  ['/warehouse', ['ADMIN', 'WAREHOUSE_MANAGER']],
  ['/dispatch', ['ADMIN', 'DISPATCHER']],
  ['/finance', ['ADMIN', 'FINANCE_MANAGER']],
];

export function canAccess(pathname: string, role: RoleName): boolean {
  if (SHARED_DETAIL.some((re) => re.test(pathname))) return true;
  const section = SECTION_ROLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return section ? section[1].includes(role) : true;
}

export function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

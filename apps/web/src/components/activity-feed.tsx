import Link from 'next/link';
import {
  ArrowRightLeft,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  MapPin,
  PackageCheck,
  PackagePlus,
  PhoneCall,
  Truck,
  UserCog,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cx, dateTime, relative } from '@/lib/format';

export interface ActivityItem {
  id: string;
  action: string;
  message: string;
  createdAt: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  user?: { firstName: string; lastName: string } | null;
  vehicle?: { id: string; stockNumber: string; year: number; make: string; model: string } | null;
}

const ICONS: Record<string, { icon: LucideIcon; className: string }> = {
  VEHICLE_REGISTERED: { icon: PackagePlus, className: 'bg-slate-100 text-slate-600' },
  VEHICLE_RECEIVED: { icon: PackagePlus, className: 'bg-sky-100 text-sky-700' },
  VEHICLE_RELOCATED: { icon: MapPin, className: 'bg-slate-100 text-slate-600' },
  STATUS_CHANGED: { icon: ArrowRightLeft, className: 'bg-brand-50 text-brand-600' },
  INSPECTION_STARTED: { icon: ClipboardCheck, className: 'bg-blue-100 text-blue-700' },
  INSPECTION_COMPLETED: { icon: CheckCircle2, className: 'bg-emerald-100 text-emerald-700' },
  PHOTOS_UPLOADED: { icon: ClipboardCheck, className: 'bg-slate-100 text-slate-600' },
  DISPATCH_CREATED: { icon: Truck, className: 'bg-violet-100 text-violet-700' },
  DISPATCH_DEPARTED: { icon: Truck, className: 'bg-blue-100 text-blue-700' },
  DISPATCH_CHECK_CALL: { icon: PhoneCall, className: 'bg-slate-100 text-slate-600' },
  DISPATCH_DELIVERED: { icon: PackageCheck, className: 'bg-emerald-100 text-emerald-700' },
  DISPATCH_CANCELLED: { icon: XCircle, className: 'bg-red-100 text-red-700' },
  ORDER_CREATED: { icon: FilePlus2, className: 'bg-slate-100 text-slate-600' },
  INVOICE_GENERATED: { icon: FilePlus2, className: 'bg-amber-100 text-amber-700' },
  INVOICE_OVERDUE: { icon: XCircle, className: 'bg-red-100 text-red-700' },
  INVOICE_VOIDED: { icon: XCircle, className: 'bg-slate-100 text-slate-600' },
  PAYMENT_RECORDED: { icon: Banknote, className: 'bg-emerald-100 text-emerald-700' },
};
const FALLBACK = { icon: UserCog, className: 'bg-slate-100 text-slate-600' };

/** Vertical activity timeline used on dashboards, vehicles and dispatches. */
export function ActivityFeed({ items, showVehicle = false, compact = false, absoluteTime = false }: {
  items: ActivityItem[];
  showVehicle?: boolean;
  compact?: boolean;
  absoluteTime?: boolean;
}) {
  if (!items.length) return <p className="px-1 py-6 text-center text-sm text-slate-500">No activity yet.</p>;
  return (
    <ol className="relative">
      {items.map((item, i) => {
        const { icon: Icon, className } = ICONS[item.action] ?? FALLBACK;
        const last = i === items.length - 1;
        return (
          <li key={item.id} className={cx('relative flex gap-3', compact ? 'pb-3.5' : 'pb-5', last && 'pb-0')}>
            {!last && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-slate-200" aria-hidden />}
            <span className={cx('relative grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-white', className)}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-[13px] leading-snug text-slate-800">
                {showVehicle && item.vehicle && (
                  <Link href={`/warehouse/inventory/${item.vehicle.id}`} className="mr-1 font-semibold text-slate-900 hover:text-brand-600">
                    {item.vehicle.stockNumber}
                  </Link>
                )}
                {item.message}
              </p>
              <p className="mt-0.5 text-[11.5px] text-slate-400">
                <time dateTime={item.createdAt} title={dateTime(item.createdAt)}>
                  {absoluteTime ? dateTime(item.createdAt) : relative(item.createdAt)}
                </time>
                {item.user && (
                  <>
                    {' · '}
                    {item.user.firstName} {item.user.lastName}
                  </>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarClock, CarFront, ClipboardList, PackageCheck, PackagePlus, Truck } from 'lucide-react';
import { IN_YARD_STATUSES, VEHICLE_STATUS_LABELS, type VehicleStatus } from '@vtp/shared';
import { ActivityFeed, type ActivityItem } from '@/components/activity-feed';
import { BarList, ColumnChart, Meter } from '@/components/charts';
import { VehicleStatusBadge } from '@/components/status';
import { ButtonLink, Card, CardHeader, EmptyState, ErrorState, Mono, PageHeader, PageLoading, Select, StatCard } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { dateTime, duration, hoursSince, relative } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { WarehouseRef } from '@/lib/types';

interface WarehouseDashboard {
  cards: { inWarehouse: number; awaitingInspection: number; readyForDispatch: number; pendingPickup: number; expectedInbound: number; receivedToday: number };
  statusCounts: Record<VehicleStatus, number>;
  throughput: Array<{ date: string; inbound: number; outbound: number }>;
  recentArrivals: Array<{
    id: string;
    stockNumber: string;
    year: number;
    make: string;
    model: string;
    color: string;
    status: VehicleStatus;
    arrivedAt: string;
    transportOrder: { orderNumber: string; customer: { name: string } };
    warehouse: { code: string } | null;
    location: { code: string } | null;
  }>;
  pendingPickup: Array<{
    id: string;
    stockNumber: string;
    year: number;
    make: string;
    model: string;
    location: { code: string } | null;
    warehouse: { code: string } | null;
    dispatch: { id: string; dispatchNumber: string; scheduledAt: string; destinationCity: string; driver: { firstName: string; lastName: string; truckUnit: string } } | null;
  }>;
  inspectionQueue: Array<{ id: string; stockNumber: string; year: number; make: string; model: string; status: VehicleStatus; arrivedAt: string; location: { code: string } | null; warehouse: { code: string } | null }>;
  occupancy: Array<{ id: string; code: string; name: string; city: string; capacity: number; occupied: number }>;
  activity: ActivityItem[];
}

export default function WarehouseDashboardPage() {
  const { user } = useAuth();
  const [warehouseId, setWarehouseId] = useState<string>(user?.warehouse?.id ?? '');
  const { data: warehouses } = useApi<WarehouseRef[]>('/warehouses');
  const { data, error, loading, reload } = useApi<WarehouseDashboard>(`/dashboard/warehouse${warehouseId ? `?warehouseId=${warehouseId}` : ''}`, { refreshMs: 30_000 });

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoading />;
  if (!data) return null;
  const { cards } = data;
  const terminalName = warehouses?.find((w) => w.id === warehouseId)?.name;

  return (
    <>
      <PageHeader
        title="Terminal overview"
        description={`${terminalName ?? 'All terminals'} · live yard status, inspections and outbound loads`}
        actions={
          <>
            <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} aria-label="Filter by terminal" className="w-52">
              <option value="">All terminals</option>
              {warehouses?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </Select>
            <ButtonLink href="/warehouse/intake" variant="primary" icon={<PackagePlus className="size-4" />}>
              Register vehicle
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="In warehouse" value={cards.inWarehouse} icon={<CarFront className="size-4" />} tone="brand" hint={`${cards.receivedToday} received today`} href="/warehouse/inventory?inYard=true" />
        <StatCard label="Awaiting inspection" value={cards.awaitingInspection} icon={<ClipboardList className="size-4" />} tone="warning" hint="Arrived, queued or in progress" href="/warehouse/inspections" />
        <StatCard label="Ready for dispatch" value={cards.readyForDispatch} icon={<PackageCheck className="size-4" />} tone="success" hint="Released to dispatch" href="/warehouse/inventory?status=READY_FOR_DISPATCH" />
        <StatCard label="Pending pickup" value={cards.pendingPickup} icon={<Truck className="size-4" />} tone="accent" hint="Assigned to a driver, on the lot" href="/warehouse/inventory?status=ASSIGNED_TO_DRIVER" />
        <StatCard label="Expected inbound" value={cards.expectedInbound} icon={<CalendarClock className="size-4" />} tone="neutral" hint="Pre-alerted, not yet received" href="/warehouse/inventory?status=EXPECTED" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Network throughput" description="Vehicles received vs. loaded out, last 14 days (all terminals)" />
          <div className="p-5">
            <ColumnChart
              ariaLabel="Vehicles received and dispatched per day over the last 14 days"
              data={data.throughput}
              xKey="date"
              series={[
                { key: 'inbound', label: 'Received' },
                { key: 'outbound', label: 'Loaded out' },
              ]}
              formatX={(d) => new Date(`${String(d)}T12:00:00`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Yard by status" description="Vehicles currently on terminal lots" />
          <div className="p-5">
            <BarList
              items={IN_YARD_STATUSES.map((s) => ({ key: s, label: VEHICLE_STATUS_LABELS[s], value: data.statusCounts[s] ?? 0 }))}
            />
            <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
              <p className="text-[13px] font-semibold text-slate-900">Terminal occupancy</p>
              {data.occupancy.map((w) => (
                <Meter key={w.id} label={`${w.name}`} value={w.occupied} max={w.capacity} sublabel={`${w.capacity - w.occupied} free slots · ${w.city}`} />
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Recently received"
            description="Latest arrivals on the lot"
            action={<ButtonLink href="/warehouse/inventory" size="sm" variant="ghost">View inventory <ArrowRight className="size-3.5" /></ButtonLink>}
          />
          {data.recentArrivals.length === 0 ? (
            <EmptyState title="No vehicles on the lot" description="Registered arrivals will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentArrivals.map((v) => (
                <li key={v.id}>
                  <Link href={`/warehouse/inventory/${v.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {v.year} {v.make} {v.model} <span className="font-normal text-slate-500">· {v.color}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[12.5px] text-slate-500">
                        <Mono>{v.stockNumber}</Mono> · {v.transportOrder.customer.name} · {v.transportOrder.orderNumber}
                      </p>
                    </div>
                    <div className="hidden text-right text-[12.5px] text-slate-500 sm:block">
                      <p className="font-medium text-slate-700">
                        {v.warehouse?.code} · {v.location?.code ?? '—'}
                      </p>
                      <p>{relative(v.arrivedAt)}</p>
                    </div>
                    <VehicleStatusBadge status={v.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Inspection queue" description="Oldest first" action={<ButtonLink href="/warehouse/inspections" size="sm" variant="ghost">Open <ArrowRight className="size-3.5" /></ButtonLink>} />
          {data.inspectionQueue.length === 0 ? (
            <EmptyState title="Queue is clear" description="No vehicles are waiting for inspection." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.inspectionQueue.map((v) => {
                const waited = hoursSince(v.arrivedAt);
                return (
                  <li key={v.id}>
                    <Link href={`/warehouse/inventory/${v.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {v.year} {v.make} {v.model}
                        </p>
                        <p className="text-[12px] text-slate-500">
                          <Mono>{v.stockNumber}</Mono> · {v.warehouse?.code} {v.location?.code}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={`text-[12px] font-semibold tabular ${waited > 24 ? 'text-amber-700' : 'text-slate-600'}`}>{duration(waited)}</p>
                        <p className="text-[11px] text-slate-400">{v.status === 'INSPECTION_IN_PROGRESS' ? 'in progress' : 'waiting'}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Pending carrier pickup" description="Assigned to drivers and staged on the lot" />
          {data.pendingPickup.length === 0 ? (
            <EmptyState title="No pickups scheduled" description="Vehicles assigned by dispatch will appear here for staging." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.pendingPickup.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/warehouse/inventory/${v.id}`} className="text-sm font-medium text-slate-900 hover:text-brand-600">
                      {v.year} {v.make} {v.model}
                    </Link>
                    <p className="text-[12px] text-slate-500">
                      <Mono>{v.stockNumber}</Mono> · slot {v.location?.code ?? '—'} ({v.warehouse?.code})
                    </p>
                  </div>
                  {v.dispatch && (
                    <Link href={`/dispatch/${v.dispatch.id}`} className="text-right text-[12.5px] hover:text-brand-600">
                      <p className="font-medium text-slate-800">
                        {v.dispatch.driver.firstName} {v.dispatch.driver.lastName} · {v.dispatch.driver.truckUnit}
                      </p>
                      <p className="text-slate-500">
                        {v.dispatch.dispatchNumber} → {v.dispatch.destinationCity} · {dateTime(v.dispatch.scheduledAt)}
                      </p>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Recent activity" description="Vehicle and inspection events" />
          <div className="max-h-[440px] overflow-y-auto px-5 py-4">
            <ActivityFeed items={data.activity} showVehicle compact />
          </div>
        </Card>
      </div>
    </>
  );
}

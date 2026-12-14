'use client';

import Link from 'next/link';
import { ArrowRight, CalendarClock, CheckCircle2, PackageCheck, Route, Truck, UserCheck } from 'lucide-react';
import { DRIVER_STATUS_LABELS, SERVICE_TYPE_LABELS, type DriverStatus, type ServiceType } from '@vtp/shared';
import { ActivityFeed, type ActivityItem } from '@/components/activity-feed';
import { ProportionBar } from '@/components/charts';
import { RouteMap } from '@/components/route-map';
import { DispatchStatusBadge } from '@/components/status';
import { ButtonLink, Card, CardHeader, EmptyState, ErrorState, Mono, PageHeader, PageLoading, StatCard } from '@/components/ui';
import { dateTime, relative } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { DispatchRow } from '@/lib/types';

interface DispatchDashboard {
  cards: { readyForDispatch: number; availableDrivers: number; scheduled: number; inTransit: number; deliveredLast7: number };
  driverCounts: Partial<Record<DriverStatus, number>>;
  readyLoads: Array<{ orderId: string; orderNumber: string; customer: string; destination: string; serviceType: ServiceType; warehouse: { id: string; code: string; city: string } | null; vehicles: number }>;
  activeDispatches: DispatchRow[];
  activity: ActivityItem[];
}

const DRIVER_CLASSES: Record<DriverStatus, string> = {
  AVAILABLE: 'bg-emerald-500',
  ASSIGNED: 'bg-violet-500',
  ON_TRIP: 'bg-blue-500',
  OFF_DUTY: 'bg-slate-300',
};

export default function DispatchBoardPage() {
  const { data, error, loading, reload } = useApi<DispatchDashboard>('/dashboard/dispatch', { refreshMs: 20_000 });

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoading />;
  if (!data) return null;
  const { cards } = data;
  const inTransit = data.activeDispatches.filter((d) => d.status === 'IN_TRANSIT');

  return (
    <>
      <PageHeader
        title="Dispatch board"
        description="Ready loads, driver availability and live (simulated) truck positions"
        actions={
          <ButtonLink href="/dispatch/new" variant="primary" icon={<Route className="size-4" />}>
            Assign load
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Ready for dispatch" value={cards.readyForDispatch} icon={<PackageCheck className="size-4" />} tone="success" hint={`${data.readyLoads.length} loads to build`} href="/dispatch/new" />
        <StatCard label="Available drivers" value={cards.availableDrivers} icon={<UserCheck className="size-4" />} tone="brand" hint="Can take a load now" />
        <StatCard label="Scheduled" value={cards.scheduled} icon={<CalendarClock className="size-4" />} tone="accent" hint="Awaiting pickup" />
        <StatCard label="In transit" value={cards.inTransit} icon={<Truck className="size-4" />} tone="warning" hint="On the road" />
        <StatCard label="Delivered (7 days)" value={cards.deliveredLast7} icon={<CheckCircle2 className="size-4" />} tone="neutral" hint="Completed trips" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Network map" description={`${inTransit.length} truck${inTransit.length === 1 ? '' : 's'} in transit · positions simulated from departure time and ETA`} />
          <div className="p-5">
            <RouteMap
              routes={data.activeDispatches.map((d) => ({
                id: d.id,
                origin: d.tracking.origin,
                destination: d.tracking.destination,
                position: d.status === 'IN_TRANSIT' ? d.tracking.position : null,
                label: d.driver.truckUnit,
                active: d.status === 'IN_TRANSIT',
              }))}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Driver availability" description="Current fleet status" />
          <div className="p-5">
            <ProportionBar
              parts={(Object.keys(DRIVER_CLASSES) as DriverStatus[]).map((s) => ({ key: s, label: DRIVER_STATUS_LABELS[s], value: data.driverCounts[s] ?? 0, className: DRIVER_CLASSES[s] }))}
            />
          </div>
          <div className="border-t border-slate-100">
            <p className="px-5 pt-4 text-[13px] font-semibold text-slate-900">Ready loads</p>
            {data.readyLoads.length === 0 ? (
              <EmptyState title="Nothing ready" description="Vehicles released by the terminal will appear here." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.readyLoads.map((l) => (
                  <li key={`${l.orderId}:${l.warehouse?.id}`}>
                    <Link href={`/dispatch/new?orderId=${l.orderId}${l.warehouse ? `&warehouseId=${l.warehouse.id}` : ''}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      <div className="grid size-9 place-items-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-700 tabular">{l.vehicles}</div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {l.warehouse?.code ?? '—'} → {l.destination}
                        </p>
                        <p className="truncate text-[12px] text-slate-500">
                          <Mono>{l.orderNumber}</Mono> · {l.customer} · {SERVICE_TYPE_LABELS[l.serviceType]}
                        </p>
                      </div>
                      <ArrowRight className="size-4 text-slate-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Active dispatches" description="Scheduled and in transit" />
          {data.activeDispatches.length === 0 ? (
            <EmptyState title="No active dispatches" description="Assign a ready load to a driver to get started." action={<ButtonLink href="/dispatch/new" variant="primary">Assign load</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.activeDispatches.map((d) => (
                <li key={d.id}>
                  <Link href={`/dispatch/${d.id}`} className="grid gap-3 px-5 py-3.5 hover:bg-slate-50 md:grid-cols-[1fr_12rem_auto] md:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {d.originCity} → {d.destinationCity}, {d.destinationProvince}
                      </p>
                      <p className="truncate text-[12px] text-slate-500">
                        <Mono>{d.dispatchNumber}</Mono> · {d.driver.firstName} {d.driver.lastName} ({d.driver.truckUnit}) · {d._count.vehicles} vehicle{d._count.vehicles === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="text-[12px] text-slate-500">
                      {d.status === 'IN_TRANSIT' ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span>{d.tracking.nearestCity ? `Near ${d.tracking.nearestCity}` : 'En route'}</span>
                            <span className="font-semibold text-slate-800 tabular">{Math.round(d.tracking.progress * 100)}%</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-r-[4px] bg-[var(--color-series-1)]" style={{ width: `${Math.round(d.tracking.progress * 100)}%` }} />
                          </div>
                          <p className="mt-1">ETA {dateTime(d.estimatedArrivalAt)}</p>
                        </>
                      ) : (
                        <p>Pickup {dateTime(d.scheduledAt)}</p>
                      )}
                    </div>
                    <DispatchStatusBadge status={d.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Dispatch activity" description="Latest events across all loads" />
          <div className="px-5 py-4">
            <ActivityFeed items={data.activity} compact />
          </div>
          {data.activity[0] && <p className="border-t border-slate-100 px-5 py-2.5 text-[11.5px] text-slate-400">Last event {relative(data.activity[0].createdAt)}</p>}
        </Card>
      </div>
    </>
  );
}

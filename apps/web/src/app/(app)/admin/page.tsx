'use client';

import { Activity, CarFront, ClipboardList, FileText, Route, Users } from 'lucide-react';
import { VEHICLE_STATUSES, VEHICLE_STATUS_LABELS, type VehicleStatus } from '@vtp/shared';
import { ActivityFeed, type ActivityItem } from '@/components/activity-feed';
import { BarList } from '@/components/charts';
import { Card, CardHeader, ErrorState, PageHeader, PageLoading, StatCard } from '@/components/ui';
import { moneyCompact } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface AdminDashboard {
  cards: { users: number; vehicles: number; inWarehouse: number; activeOrders: number; activeDispatches: number; outstandingCents: number };
  statusCounts: Record<VehicleStatus, number>;
  queues: Array<{ name: string; counts: Record<string, number> }>;
  activity: ActivityItem[];
}

export default function AdminPage() {
  const { data, error, reload } = useApi<AdminDashboard>('/dashboard/admin', { refreshMs: 20_000 });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading />;
  const { cards } = data;

  return (
    <>
      <PageHeader title="Control centre" description="Platform-wide view across terminals, dispatch, billing and background jobs" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Users" value={cards.users} icon={<Users className="size-4" />} />
        <StatCard label="Vehicles" value={cards.vehicles} icon={<CarFront className="size-4" />} tone="brand" href="/warehouse/inventory" />
        <StatCard label="On terminal lots" value={cards.inWarehouse} icon={<ClipboardList className="size-4" />} tone="warning" href="/warehouse" />
        <StatCard label="Active orders" value={cards.activeOrders} icon={<Activity className="size-4" />} tone="accent" />
        <StatCard label="Active dispatches" value={cards.activeDispatches} icon={<Route className="size-4" />} tone="success" href="/dispatch" />
        <StatCard label="Outstanding A/R" value={moneyCompact(cards.outstandingCents)} icon={<FileText className="size-4" />} tone="danger" href="/finance" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Vehicles by lifecycle status" />
          <div className="p-5">
            <BarList items={VEHICLE_STATUSES.map((s) => ({ key: s, label: VEHICLE_STATUS_LABELS[s], value: data.statusCounts[s] ?? 0 }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Background job queues" description="BullMQ (Redis) — retried with exponential backoff" />
          <div className="divide-y divide-slate-100">
            {data.queues.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Queue stats unavailable.</p>}
            {data.queues.map((q) => (
              <div key={q.name} className="px-5 py-4">
                <p className="text-sm font-semibold text-slate-900">{q.name}</p>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[12px]">
                  {['waiting', 'active', 'completed', 'failed'].map((k) => (
                    <div key={k} className="rounded-md bg-slate-50 py-1.5">
                      <p className={`text-base font-semibold tabular ${k === 'failed' && (q.counts[k] ?? 0) > 0 ? 'text-red-600' : 'text-slate-900'}`}>{q.counts[k] ?? 0}</p>
                      <p className="text-slate-500 capitalize">{k}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Audit trail" description="Latest activity across all modules" />
          <div className="px-5 py-4">
            <ActivityFeed items={data.activity} showVehicle compact />
          </div>
        </Card>
      </div>
    </>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { DispatchStatus, VehicleStatus } from '@vtp/shared';
import { ActivityFeed, type ActivityItem } from '@/components/activity-feed';
import { RouteMap } from '@/components/route-map';
import { DispatchStatusBadge, VehicleStatusBadge } from '@/components/status';
import { useToast } from '@/components/toast';
import { Button, Card, CardHeader, ConfirmDialog, DescriptionList, ErrorState, Mono, PageHeader, PageLoading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ApiError, api } from '@/lib/api';
import { dateTime, km } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { DispatchRow } from '@/lib/types';

interface DispatchDetail extends DispatchRow {
  allowedTransitions: DispatchStatus[];
  notes: string | null;
  driver: DispatchRow['driver'] & { phone: string; capacity: number };
  vehicles: Array<{ vehicle: { id: string; stockNumber: string; vin: string; year: number; make: string; model: string; color: string; status: VehicleStatus } }>;
  activities: ActivityItem[];
}

const ACTIONS: Record<string, { label: string; verb: string; tone: 'primary' | 'success' | 'danger' }> = {
  IN_TRANSIT: { label: 'Mark departed', verb: 'Confirm the truck has left the terminal. Vehicles move to Dispatched and their yard slots are freed.', tone: 'primary' },
  DELIVERED: { label: 'Mark delivered', verb: 'Confirm all vehicles were delivered. The driver becomes available again.', tone: 'success' },
  CANCELLED: { label: 'Cancel dispatch', verb: 'Vehicles return to Ready for dispatch and the driver is released.', tone: 'danger' },
};

export default function DispatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { hasRole } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useApi<DispatchDetail>(`/dispatches/${id}`, { refreshMs: 30_000 });
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading />;
  const canEdit = hasRole('DISPATCHER');

  async function changeStatus(status: string) {
    setBusy(true);
    try {
      await api(`/dispatches/${id}/status`, { method: 'PATCH', body: { status } });
      toast.success('Dispatch updated');
      setPending(null);
      reload();
    } catch (err) {
      toast.error('Update failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={`${data.originCity} → ${data.destinationCity}, ${data.destinationProvince}`}
        back={{ href: '/dispatch', label: 'Dispatch board' }}
        meta={
          <>
            <Mono className="text-slate-500">{data.dispatchNumber}</Mono>
            <DispatchStatusBadge status={data.status} />
          </>
        }
        actions={
          canEdit &&
          data.allowedTransitions.map((s) => (
            <Button key={s} variant={ACTIONS[s]?.tone ?? 'secondary'} onClick={() => setPending(s)}>
              {ACTIONS[s]?.label ?? s}
            </Button>
          ))
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader
              title="Route"
              description={data.status === 'IN_TRANSIT' ? `${Math.round(data.tracking.progress * 100)}% complete · ${km(data.tracking.remainingKm)} remaining${data.tracking.nearestCity ? ` · near ${data.tracking.nearestCity}` : ''} (simulated)` : `${km(data.distanceKm)} estimated`}
            />
            <div className="p-5">
              <RouteMap routes={[{ id: data.id, origin: data.tracking.origin, destination: data.tracking.destination, position: data.status === 'IN_TRANSIT' ? data.tracking.position : null, label: data.driver.truckUnit }]} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Details" />
            <div className="p-5">
              <DescriptionList
                items={[
                  { label: 'Order', value: data.transportOrder.orderNumber },
                  { label: 'Customer', value: data.transportOrder.customer.name },
                  { label: 'Driver', value: `${data.driver.firstName} ${data.driver.lastName} · unit ${data.driver.truckUnit}` },
                  { label: 'Driver phone', value: data.driver.phone },
                  { label: 'Pickup', value: `${data.originName} · ${dateTime(data.scheduledAt)}` },
                  { label: 'Destination', value: `${data.destinationAddress}, ${data.destinationCity}, ${data.destinationProvince}` },
                  { label: 'Departed', value: dateTime(data.departedAt) },
                  { label: data.deliveredAt ? 'Delivered' : 'ETA', value: dateTime(data.deliveredAt ?? data.estimatedArrivalAt) },
                  ...(data.notes ? [{ label: 'Notes', value: data.notes }] : []),
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title={`Vehicles (${data.vehicles.length})`} />
            <ul className="divide-y divide-slate-100">
              {data.vehicles.map(({ vehicle: v }) => (
                <li key={v.id}>
                  <Link href={`/warehouse/inventory/${v.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900">
                        {v.year} {v.make} {v.model} <span className="font-normal text-slate-500">· {v.color}</span>
                      </p>
                      <p className="text-[12px] text-slate-500">
                        <Mono>{v.stockNumber}</Mono> · VIN <Mono>{v.vin}</Mono>
                      </p>
                    </div>
                    <VehicleStatusBadge status={v.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <Card>
          <CardHeader title="Timeline" />
          <div className="px-5 py-4">
            <ActivityFeed items={data.activities} absoluteTime />
          </div>
        </Card>
      </div>
      {pending && (
        <ConfirmDialog
          open
          onClose={() => setPending(null)}
          onConfirm={() => changeStatus(pending)}
          title={ACTIONS[pending]?.label ?? 'Update status'}
          description={ACTIONS[pending]?.verb}
          confirmLabel={ACTIONS[pending]?.label}
          tone={ACTIONS[pending]?.tone}
          loading={busy}
        />
      )}
    </>
  );
}

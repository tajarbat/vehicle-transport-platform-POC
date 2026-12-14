'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, PackageCheck, Truck, UserRound } from 'lucide-react';
import { estimateRoadKm, estimateTransitHours } from '@vtp/shared';
import { CityProvinceInput } from '@/components/city-input';
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Mono, PageHeader, PageLoading, Textarea } from '@/components/ui';
import { useToast } from '@/components/toast';
import { ApiError, api, type Paginated } from '@/lib/api';
import { cx, dateTime, duration, km, toLocalInput } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { DispatchRow, Driver, VehicleRow } from '@/lib/types';

interface WarehouseSummary {
  id: string;
  code: string;
  name: string;
  city: string;
}
interface Load {
  key: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  deliveryCity: string;
  deliveryProvince: string;
  warehouse: { id: string; code: string; name: string };
  vehicles: VehicleRow[];
}

function defaultPickup(): string {
  const d = new Date(Date.now() + 2 * 3_600_000);
  d.setMinutes(0, 0, 0);
  return toLocalInput(d);
}

function AssignLoad() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const ready = useApi<Paginated<VehicleRow>>('/vehicles?status=READY_FOR_DISPATCH&pageSize=100&sortBy=arrivedAt&sortOrder=asc');
  const drivers = useApi<Paginated<Driver>>('/drivers?status=AVAILABLE&pageSize=100&sortOrder=asc');
  const { data: warehouses } = useApi<WarehouseSummary[]>('/warehouses');

  const loads = useMemo<Load[]>(() => {
    const map = new Map<string, Load>();
    for (const v of ready.data?.data ?? []) {
      if (!v.warehouse) continue;
      const key = `${v.transportOrder.id}:${v.warehouse.id}`;
      const load = map.get(key) ?? {
        key,
        orderId: v.transportOrder.id,
        orderNumber: v.transportOrder.orderNumber,
        customer: v.transportOrder.customer.name,
        deliveryCity: v.transportOrder.deliveryCity,
        deliveryProvince: v.transportOrder.deliveryProvince,
        warehouse: v.warehouse,
        vehicles: [],
      };
      load.vehicles.push(v);
      map.set(key, load);
    }
    return [...map.values()].sort((a, b) => b.vehicles.length - a.vehicles.length);
  }, [ready.data]);

  const [loadKey, setLoadKey] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [driverId, setDriverId] = useState<string | null>(null);
  const [scheduledAt, setScheduledAt] = useState(defaultPickup);
  const [destination, setDestination] = useState({ address: '', city: '', province: '' });
  const [override, setOverride] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Preselect from ?orderId=&warehouseId= (links from the dispatch board).
  useEffect(() => {
    if (loadKey || !loads.length) return;
    const orderId = params.get('orderId');
    const warehouseId = params.get('warehouseId');
    const match = loads.find((l) => l.orderId === orderId && (!warehouseId || l.warehouse.id === warehouseId));
    if (match) pickLoad(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loads]);

  const load = loads.find((l) => l.key === loadKey) ?? null;
  const driver = drivers.data?.data.find((d) => d.id === driverId) ?? null;

  function pickLoad(l: Load) {
    setLoadKey(l.key);
    setSelected(new Set(l.vehicles.map((v) => v.id)));
    setDestination({ address: '', city: l.deliveryCity, province: l.deliveryProvince });
    setOverride(false);
    setFormError(null);
    if (driver && driver.capacity < l.vehicles.length) setDriverId(null);
  }

  function toggleVehicle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const originCity = warehouses?.find((w) => w.id === load?.warehouse.id)?.city ?? '';
  const destCity = override ? destination.city : (load?.deliveryCity ?? '');
  const distance = originCity && destCity ? estimateRoadKm(originCity, destCity) : 0;
  const transitHours = distance ? estimateTransitHours(distance) : 0;
  const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;
  const eta = scheduledDate && transitHours ? new Date(scheduledDate.getTime() + transitHours * 3_600_000) : null;
  const overCapacity = !!driver && selected.size > driver.capacity;

  const problems: string[] = [];
  if (!load) problems.push('Choose a ready load');
  else if (selected.size === 0) problems.push('Select at least one vehicle');
  if (!driver) problems.push('Choose an available driver');
  if (overCapacity) problems.push(`Selection exceeds ${driver?.firstName}'s trailer capacity (${driver?.capacity})`);
  if (!scheduledDate || Number.isNaN(scheduledDate.getTime())) problems.push('Set a pickup time');
  if (override && (destination.address.trim().length < 3 || destination.city.trim().length < 2 || !destination.province)) problems.push('Complete the destination override');

  async function submit() {
    if (!load || !driver || problems.length) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const created = await api<DispatchRow>('/dispatches', {
        method: 'POST',
        body: {
          transportOrderId: load.orderId,
          vehicleIds: [...selected],
          driverId: driver.id,
          scheduledAt: new Date(scheduledAt).toISOString(),
          ...(override ? { destinationAddress: destination.address.trim(), destinationCity: destination.city.trim(), destinationProvince: destination.province } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      toast.success(`${created.dispatchNumber} created`, `${selected.size} vehicle${selected.size === 1 ? '' : 's'} assigned to ${driver.firstName} ${driver.lastName}`);
      router.push(`/dispatch/${created.id}`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create the dispatch');
      setSubmitting(false);
      ready.reload();
      drivers.reload();
    }
  }

  if (ready.error && !ready.data) return <ErrorState error={ready.error} onRetry={ready.reload} />;
  if (!ready.data || !drivers.data) return <PageLoading />;

  return (
    <>
      <PageHeader title="Assign load" description="Build a load from vehicles released for dispatch, then assign an available driver." back={{ href: '/dispatch', label: 'Dispatch board' }} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="1. Ready load" description="Vehicles are grouped by transport order and pickup terminal" />
            {loads.length === 0 ? (
              <EmptyState icon={<PackageCheck className="size-5" />} title="No vehicles ready for dispatch" description="When the terminal marks vehicles Ready for dispatch they appear here." />
            ) : (
              <div className="grid gap-3 p-5 md:grid-cols-2">
                {loads.map((l) => (
                  <button
                    key={l.key}
                    type="button"
                    onClick={() => pickLoad(l)}
                    className={cx(
                      'rounded-lg p-3.5 text-left ring-1 transition',
                      l.key === loadKey ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200 hover:ring-slate-300',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Mono className="text-[12px] text-slate-500">{l.orderNumber}</Mono>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-700 tabular">
                        {l.vehicles.length} ready
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {l.warehouse.code} → {l.deliveryCity}, {l.deliveryProvince}
                    </p>
                    <p className="text-[12.5px] text-slate-500">{l.customer}</p>
                  </button>
                ))}
              </div>
            )}
            {load && (
              <div className="border-t border-slate-100 px-5 py-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-slate-900">Vehicles on this load</p>
                  <button type="button" className="text-[12.5px] font-medium text-brand-600 hover:underline" onClick={() => setSelected(selected.size === load.vehicles.length ? new Set() : new Set(load.vehicles.map((v) => v.id)))}>
                    {selected.size === load.vehicles.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                  {load.vehicles.map((v) => (
                    <li key={v.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={selected.has(v.id)} onChange={() => toggleVehicle(v.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-900">
                            {v.year} {v.make} {v.model} <span className="font-normal text-slate-500">· {v.color}</span>
                          </span>
                          <span className="block text-[12px] text-slate-500">
                            <Mono>{v.stockNumber}</Mono> · VIN <Mono>{v.vin}</Mono>
                          </span>
                        </span>
                        <span className="text-[12px] font-medium text-slate-600">{v.location?.code ?? '—'}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="2. Driver" description="Only drivers marked Available are listed" />
            {drivers.data.data.length === 0 ? (
              <EmptyState icon={<UserRound className="size-5" />} title="No drivers available" description="Mark a driver as available from the Drivers page, or wait for a delivery to complete." />
            ) : (
              <div className="grid gap-3 p-5 md:grid-cols-2">
                {drivers.data.data.map((d) => {
                  const tooSmall = selected.size > d.capacity;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={tooSmall}
                      onClick={() => setDriverId(d.id)}
                      className={cx(
                        'flex items-start gap-3 rounded-lg p-3.5 text-left ring-1 transition disabled:cursor-not-allowed disabled:opacity-50',
                        d.id === driverId ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200 hover:ring-slate-300',
                      )}
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
                        <Truck className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">
                          {d.firstName} {d.lastName}
                        </span>
                        <span className="block text-[12.5px] text-slate-500">
                          Unit {d.truckUnit} · {d.trailerType} · {d.homeBase}, {d.province}
                        </span>
                        <span className={cx('mt-1 block text-[12px] font-medium', tooSmall ? 'text-red-600' : 'text-slate-600')}>
                          Capacity {d.capacity} vehicles{tooSmall ? ' — too small for this selection' : ''}
                        </span>
                      </span>
                      {d.id === driverId && <Check className="size-4 text-brand-600" />}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="3. Schedule & destination" />
            <div className="grid gap-5 p-5 md:grid-cols-2">
              <Field label="Pickup at terminal" required hint="Local time">
                <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
              </Field>
              <Field label="Delivery destination">
                <label className="flex h-9 items-center gap-2 text-[13px] text-slate-700">
                  <input type="checkbox" className="size-4 accent-brand-600" checked={override} onChange={(e) => setOverride(e.target.checked)} disabled={!load} />
                  Deliver somewhere other than the order address
                </label>
              </Field>
              {override && (
                <>
                  <Field label="Destination address" required>
                    <Input value={destination.address} onChange={(e) => setDestination({ ...destination, address: e.target.value })} placeholder="Street address" maxLength={160} />
                  </Field>
                  <Field label="City / province" required>
                    <CityProvinceInput label="Destination" city={destination.city} province={destination.province} onChange={(v) => setDestination({ ...destination, ...v })} />
                  </Field>
                </>
              )}
              <Field label="Driver notes" className="md:col-span-2">
                <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="Gate codes, receiving hours, contact on delivery…" />
              </Field>
            </div>
          </Card>
        </div>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader title="Load summary" />
            <dl className="space-y-3 px-5 py-4 text-[13px]">
              <Row label="Order">{load ? <Mono>{load.orderNumber}</Mono> : '—'}</Row>
              <Row label="Customer">{load?.customer ?? '—'}</Row>
              <Row label="Pickup">{load ? `${load.warehouse.name}` : '—'}</Row>
              <Row label="Destination">{load ? (override ? `${destination.city || '—'}, ${destination.province || '—'}` : `${load.deliveryCity}, ${load.deliveryProvince}`) : '—'}</Row>
              <Row label="Vehicles">
                {selected.size}
                {driver ? ` of ${driver.capacity}` : ''}
              </Row>
              <Row label="Driver">{driver ? `${driver.firstName} ${driver.lastName} (${driver.truckUnit})` : '—'}</Row>
              <Row label="Est. distance">{distance ? km(distance) : '—'}</Row>
              <Row label="Est. transit">{transitHours ? duration(transitHours) : '—'}</Row>
              <Row label="Est. arrival">{eta ? dateTime(eta) : '—'}</Row>
            </dl>
            <div className="space-y-3 border-t border-slate-100 px-5 py-4">
              {formError && <Alert tone="danger" title="Dispatch not created">{formError}</Alert>}
              {problems.length > 0 && load && (
                <ul className="space-y-1 text-[12.5px] text-slate-500">
                  {problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
              )}
              <Button variant="primary" className="w-full" onClick={submit} loading={submitting} disabled={problems.length > 0}>
                Create dispatch
              </Button>
              <p className="text-[11.5px] leading-relaxed text-slate-500">Vehicles move to Assigned to driver, the driver is notified, and an invoice is generated for the order if none exists.</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  );
}

export default function AssignLoadPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AssignLoad />
    </Suspense>
  );
}

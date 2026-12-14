'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { LOCATION_TYPE_LABELS, VEHICLE_STATUS_LABELS, VEHICLE_STATUS_TONE, type LocationType, type StatusTone, type VehicleStatus } from '@vtp/shared';
import { Meter } from '@/components/charts';
import { Card, CardHeader, ErrorState, PageHeader, PageLoading, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cx } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface WarehouseSummary {
  id: string;
  code: string;
  name: string;
  city: string;
  capacity: number;
  occupied: number;
}
interface YardDetail {
  id: string;
  name: string;
  address: string;
  city: string;
  province: string;
  locations: Array<{
    id: string;
    code: string;
    zone: string;
    type: LocationType;
    isActive: boolean;
    vehicle: { id: string; stockNumber: string; make: string; model: string; year: number; color: string; status: VehicleStatus; vin: string } | null;
  }>;
}

const SLOT_TONE: Record<StatusTone, string> = {
  neutral: 'bg-slate-100 ring-slate-300 text-slate-700',
  info: 'bg-sky-50 ring-sky-300 text-sky-900',
  warning: 'bg-amber-50 ring-amber-300 text-amber-900',
  progress: 'bg-blue-50 ring-blue-300 text-blue-900',
  success: 'bg-emerald-50 ring-emerald-300 text-emerald-900',
  accent: 'bg-violet-50 ring-violet-300 text-violet-900',
  danger: 'bg-red-50 ring-red-300 text-red-900',
};
const DOT: Record<StatusTone, string> = {
  neutral: 'bg-slate-400',
  info: 'bg-sky-500',
  warning: 'bg-amber-500',
  progress: 'bg-blue-500',
  success: 'bg-emerald-500',
  accent: 'bg-violet-500',
  danger: 'bg-red-500',
};

export default function YardPage() {
  const { user } = useAuth();
  const { data: warehouses } = useApi<WarehouseSummary[]>('/warehouses', { refreshMs: 30_000 });
  const [warehouseId, setWarehouseId] = useState(user?.warehouse?.id ?? '');
  useEffect(() => {
    if (!warehouseId && warehouses?.[0]) setWarehouseId(warehouses[0].id);
  }, [warehouses, warehouseId]);
  const { data, error, reload } = useApi<YardDetail>(warehouseId ? `/warehouses/${warehouseId}` : null, { refreshMs: 30_000 });

  const zones = useMemo(() => {
    const map = new Map<string, YardDetail['locations']>();
    for (const l of data?.locations ?? []) map.set(l.zone, [...(map.get(l.zone) ?? []), l]);
    return [...map.entries()];
  }, [data]);
  const present = useMemo(() => [...new Set((data?.locations ?? []).flatMap((l) => (l.vehicle ? [l.vehicle.status] : [])))], [data]);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!warehouses) return <PageLoading />;
  const summary = warehouses.find((w) => w.id === warehouseId);

  return (
    <>
      <PageHeader
        title="Yard map"
        description="Live slot occupancy by zone. Select a vehicle to open its record."
        actions={<Segmented value={warehouseId} onChange={setWarehouseId} options={warehouses.map((w) => ({ value: w.id, label: w.code, count: w.occupied }))} />}
      />
      {summary && data && (
        <div className="mb-6 grid gap-4 md:grid-cols-[1fr_2fr]">
          <Card className="p-5">
            <p className="text-sm font-semibold text-slate-900">{data.name}</p>
            <p className="text-[13px] text-slate-500">
              {data.address}, {data.city}, {data.province}
            </p>
            <div className="mt-4">
              <Meter label="Occupancy" value={summary.occupied} max={summary.capacity} sublabel={`${summary.capacity - summary.occupied} slots free`} />
            </div>
          </Card>
          <Card className="p-5">
            <p className="mb-3 text-[13px] font-semibold text-slate-900">Legend</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded border border-dashed border-slate-300 bg-white" /> Free
              </span>
              {present.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className={cx('size-3 rounded', DOT[VEHICLE_STATUS_TONE[s]])} /> {VEHICLE_STATUS_LABELS[s]}
                </span>
              ))}
            </div>
          </Card>
        </div>
      )}
      {!data ? (
        <PageLoading />
      ) : (
        <div className="space-y-6">
          {zones.map(([zone, slots]) => {
            const used = slots.filter((s) => s.vehicle).length;
            return (
              <Card key={zone}>
                <CardHeader
                  title={zone === 'INS' ? 'Inspection bays' : `Zone ${zone}`}
                  description={`${LOCATION_TYPE_LABELS[slots[0]!.type]} · ${used} of ${slots.length} occupied`}
                />
                <div className="grid grid-cols-2 gap-2.5 p-5 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
                  {slots.map((slot) =>
                    slot.vehicle ? (
                      <Link
                        key={slot.id}
                        href={`/warehouse/inventory/${slot.vehicle.id}`}
                        className={cx('group rounded-lg p-2.5 ring-1 transition hover:-translate-y-0.5 hover:shadow-pop', SLOT_TONE[VEHICLE_STATUS_TONE[slot.vehicle.status]])}
                        title={`${slot.vehicle.year} ${slot.vehicle.make} ${slot.vehicle.model} · ${VEHICLE_STATUS_LABELS[slot.vehicle.status]}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold tracking-wide opacity-70">{slot.code}</span>
                          <span className={cx('size-2 rounded-full', DOT[VEHICLE_STATUS_TONE[slot.vehicle.status]])} />
                        </div>
                        <p className="mt-1 truncate text-[12.5px] font-semibold">
                          {slot.vehicle.make} {slot.vehicle.model}
                        </p>
                        <p className="truncate font-mono text-[11px] opacity-70">{slot.vehicle.stockNumber}</p>
                        <p className="mt-0.5 truncate text-[11px] opacity-80">{VEHICLE_STATUS_LABELS[slot.vehicle.status]}</p>
                      </Link>
                    ) : (
                      <div key={slot.id} className="grid min-h-[86px] place-items-center rounded-lg border border-dashed border-slate-300 bg-white text-center">
                        <div>
                          <p className="text-[11px] font-semibold tracking-wide text-slate-400">{slot.code}</p>
                          <p className="text-[11px] text-slate-400">{slot.isActive ? 'Free' : 'Out of service'}</p>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

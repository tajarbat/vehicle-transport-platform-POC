'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRightLeft, Check, ClipboardCheck, MapPin, PackageCheck, PackageOpen, RotateCcw, Truck } from 'lucide-react';
import { CONDITION_LABELS, INSPECTION_KIND_LABELS, SERVICE_TYPE_LABELS, VEHICLE_STATUSES, VEHICLE_STATUS_LABELS, type VehicleStatus } from '@vtp/shared';
import { ActivityFeed } from '@/components/activity-feed';
import { PhotoGallery } from '@/components/inspection-fields';
import { DispatchStatusBadge, InspectionStateBadge, VehicleStatusBadge } from '@/components/status';
import { useToast } from '@/components/toast';
import { Badge, Button, ButtonLink, Card, CardHeader, ConfirmDialog, DescriptionList, ErrorState, Field, Input, Modal, Mono, PageHeader, PageLoading, Select, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cx, dateTime, km, num, toLocalInput } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { Inspection, VehicleDetail, WarehouseRef } from '@/lib/types';

function LifecycleStepper({ status }: { status: VehicleStatus }) {
  const current = VEHICLE_STATUSES.indexOf(status);
  return (
    <ol className="flex overflow-x-auto pb-1" aria-label="Vehicle lifecycle">
      {VEHICLE_STATUSES.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className="flex min-w-[92px] flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span className={cx('h-0.5 flex-1', i === 0 ? 'bg-transparent' : i <= current ? 'bg-brand-500' : 'bg-slate-200')} />
              <span
                className={cx(
                  'grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold',
                  done && 'bg-brand-500 text-white',
                  active && 'bg-brand-600 text-white ring-4 ring-brand-100',
                  !done && !active && 'bg-white text-slate-400 ring-1 ring-slate-300',
                )}
                aria-current={active ? 'step' : undefined}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className={cx('h-0.5 flex-1', i === VEHICLE_STATUSES.length - 1 ? 'bg-transparent' : i < current ? 'bg-brand-500' : 'bg-slate-200')} />
            </div>
            <span className={cx('mt-1.5 px-1 text-[11px] leading-tight', active ? 'font-semibold text-slate-900' : 'text-slate-500')}>{VEHICLE_STATUS_LABELS[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function InspectionCard({ inspection }: { inspection: Inspection }) {
  return (
    <div className="rounded-lg p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{INSPECTION_KIND_LABELS[inspection.kind]}</p>
          <p className="text-[12px] text-slate-500">
            {dateTime(inspection.startedAt)}
            {inspection.inspector && ` · ${inspection.inspector.firstName} ${inspection.inspector.lastName}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {inspection.status === 'IN_PROGRESS' ? <Badge tone="progress">In progress</Badge> : <Badge tone="success">Completed</Badge>}
          {inspection.status === 'IN_PROGRESS' && (
            <ButtonLink href={`/warehouse/inspections/${inspection.id}`} size="sm" variant="primary">
              Continue
            </ButtonLink>
          )}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
        <div>
          <p className="text-slate-500">Exterior</p>
          <p className="font-medium text-slate-900">{inspection.exteriorCondition ? CONDITION_LABELS[inspection.exteriorCondition] : '—'}</p>
        </div>
        <div>
          <p className="text-slate-500">Interior</p>
          <p className="font-medium text-slate-900">{inspection.interiorCondition ? CONDITION_LABELS[inspection.interiorCondition] : '—'}</p>
        </div>
        <div>
          <p className="text-slate-500">Odometer / fuel</p>
          <p className="font-medium text-slate-900">
            {km(inspection.odometerKm)}
            {inspection.fuelLevelPct !== null && ` · ${inspection.fuelLevelPct}%`}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Keys</p>
          <p className="font-medium text-slate-900">{inspection.keysCount ?? '—'}</p>
        </div>
      </div>
      {inspection.damages.length > 0 && (
        <ul className="mt-3 space-y-1 text-[13px]">
          {inspection.damages.map((d, i) => (
            <li key={i} className="flex items-center gap-2">
              <Badge tone={d.severity === 'MAJOR' ? 'danger' : d.severity === 'MODERATE' ? 'warning' : 'neutral'}>{d.severity.toLowerCase()}</Badge>
              <span className="text-slate-800">
                {d.area} — {d.type}
              </span>
              {d.note && <span className="text-slate-500">· {d.note}</span>}
            </li>
          ))}
        </ul>
      )}
      {inspection.missingAccessories.length > 0 && (
        <p className="mt-2 text-[13px] text-amber-800">Missing: {inspection.missingAccessories.join(', ')}</p>
      )}
      {inspection.notes && <p className="mt-2 text-[13px] text-slate-600">{inspection.notes}</p>}
      {inspection.photos.length > 0 && (
        <div className="mt-3">
          <PhotoGallery photos={inspection.photos} />
        </div>
      )}
    </div>
  );
}

export default function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { hasRole } = useAuth();
  const canManage = hasRole('WAREHOUSE_MANAGER');
  const { data: v, error, loading, reload, setData } = useApi<VehicleDetail>(`/vehicles/${id}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ status: VehicleStatus; title: string; description: string; label: string } | null>(null);
  const [note, setNote] = useState('');
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [relocateOpen, setRelocateOpen] = useState(false);

  if (error && !v) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !v) return <PageLoading />;

  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(success);
      await reload();
    } catch (err) {
      toast.error('Action failed', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const changeStatus = (status: VehicleStatus) =>
    run(
      status,
      async () => {
        const updated = await api<VehicleDetail>(`/vehicles/${id}/status`, { method: 'PATCH', body: { status, note: note.trim() || undefined } });
        setData(updated);
        setConfirm(null);
        setNote('');
      },
      `Status changed to ${VEHICLE_STATUS_LABELS[status]}`,
    );

  const startInspection = async () => {
    setBusy('inspect');
    try {
      const inspection = await api<{ id: string }>(`/inspections/start/${id}`, { method: 'POST' });
      router.push(`/warehouse/inspections/${inspection.id}`);
    } catch (err) {
      toast.error('Could not start inspection', (err as Error).message);
      setBusy(null);
    }
  };

  const openInspection = v.inspections.find((i) => i.status === 'IN_PROGRESS' && i.kind === 'FULL');
  const activeDispatch = v.dispatches.find((d) => d.dispatch.status === 'SCHEDULED' || d.dispatch.status === 'IN_TRANSIT')?.dispatch ?? v.dispatches[0]?.dispatch;
  const order = v.transportOrder;

  const actions = canManage && (
    <>
      {v.status === 'EXPECTED' && (
        <Button variant="primary" icon={<PackageOpen className="size-4" />} onClick={() => setReceiveOpen(true)}>
          Receive vehicle
        </Button>
      )}
      {v.status === 'ARRIVED' && (
        <Button variant="primary" icon={<ClipboardCheck className="size-4" />} loading={busy === 'AWAITING_INSPECTION'} onClick={() => void changeStatus('AWAITING_INSPECTION')}>
          Queue for inspection
        </Button>
      )}
      {v.status === 'AWAITING_INSPECTION' && (
        <Button variant="primary" icon={<ClipboardCheck className="size-4" />} loading={busy === 'inspect'} onClick={() => void startInspection()}>
          Start inspection
        </Button>
      )}
      {v.status === 'INSPECTION_IN_PROGRESS' && openInspection && (
        <ButtonLink href={`/warehouse/inspections/${openInspection.id}`} variant="primary" icon={<ClipboardCheck className="size-4" />}>
          Continue inspection
        </ButtonLink>
      )}
      {v.allowedTransitions.includes('READY_FOR_DISPATCH') && (
        <Button
          variant="success"
          icon={<PackageCheck className="size-4" />}
          onClick={() => setConfirm({ status: 'READY_FOR_DISPATCH', title: 'Release to dispatch?', description: 'The vehicle will appear on the dispatch board as ready for assignment.', label: 'Release to dispatch' })}
        >
          Release to dispatch
        </Button>
      )}
      {v.allowedTransitions.includes('AWAITING_INSPECTION') && v.status !== 'ARRIVED' && (
        <Button
          icon={<RotateCcw className="size-4" />}
          onClick={() => setConfirm({ status: 'AWAITING_INSPECTION', title: 'Send back for re-inspection?', description: 'The vehicle returns to the inspection queue and is removed from the dispatch board.', label: 'Send to re-inspection' })}
        >
          Re-inspect
        </Button>
      )}
      {v.location && v.warehouse && (
        <Button icon={<ArrowRightLeft className="size-4" />} onClick={() => setRelocateOpen(true)}>
          Move slot
        </Button>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        back={{ href: '/warehouse/inventory', label: 'Inventory' }}
        title={`${v.year} ${v.make} ${v.model}`}
        meta={
          <>
            <VehicleStatusBadge status={v.status} />
            <InspectionStateBadge state={v.inspectionStatus} />
            <span className="text-[13px] text-slate-500">
              <Mono>{v.stockNumber}</Mono> · VIN <Mono className="text-slate-700">{v.vin}</Mono>
            </span>
          </>
        }
        actions={actions}
      />

      <Card className="mb-6 px-5 py-4">
        <LifecycleStepper status={v.status} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Vehicle details" />
            <div className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Stock number', value: <Mono>{v.stockNumber}</Mono> },
                  { label: 'VIN', value: <Mono>{v.vin}</Mono> },
                  { label: 'Year / make / model', value: `${v.year} ${v.make} ${v.model}` },
                  { label: 'Trim', value: v.trim ?? '—' },
                  { label: 'Colour', value: v.color },
                  { label: 'Odometer', value: km(v.odometerKm) },
                  { label: 'Condition', value: v.conditionSummary ? CONDITION_LABELS[v.conditionSummary] : 'Not rated' },
                  { label: 'Arrived', value: v.arrivedAt ? dateTime(v.arrivedAt) : v.expectedAt ? `Expected ${dateTime(v.expectedAt)}` : '—' },
                  { label: 'Delivered', value: v.deliveredAt ? dateTime(v.deliveredAt) : '—' },
                ]}
              />
              {v.intakeNotes && <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] text-slate-600">{v.intakeNotes}</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Inspections" description="Arrival walk-around and pre-dispatch inspection records" />
            <div className="space-y-4 p-5">
              {v.inspections.length === 0 ? <p className="text-[13px] text-slate-500">No inspections yet.</p> : v.inspections.map((i) => <InspectionCard key={i.id} inspection={i} />)}
            </div>
          </Card>

          <Card>
            <CardHeader title="Audit trail" description="Every status change and operation on this vehicle" />
            <div className="px-5 py-4">
              <ActivityFeed items={v.activities} absoluteTime />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Location" />
            <div className="flex items-start gap-3 p-5">
              <span className="grid size-10 place-items-center rounded-lg bg-brand-50 text-brand-600">{v.warehouse ? <MapPin className="size-5" /> : <Truck className="size-5" />}</span>
              <div className="text-[13px]">
                {v.warehouse ? (
                  <>
                    <p className="font-semibold text-slate-900">{v.warehouse.name}</p>
                    <p className="text-slate-500">
                      Slot <span className="font-semibold text-slate-800">{v.location?.code ?? 'unassigned'}</span>
                      {v.location && ` · zone ${v.location.zone}`}
                    </p>
                  </>
                ) : (
                  <p className="font-medium text-slate-800">
                    {v.status === 'EXPECTED' ? 'Inbound — not yet received' : v.status === 'DELIVERED' ? `Delivered to ${order.deliveryCity}, ${order.deliveryProvince}` : 'On carrier, in transit'}
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Transport order" />
            <div className="p-5">
              <DescriptionList
                columns={1}
                items={[
                  { label: 'Order', value: `${order.orderNumber}${order.customerReference ? ` · ${order.customerReference}` : ''}` },
                  { label: 'Customer', value: `${order.customer.name} — ${order.customer.contactName}, ${order.customer.phone}` },
                  { label: 'Pickup', value: `${order.pickupAddress}, ${order.pickupCity}, ${order.pickupProvince}` },
                  { label: 'Destination', value: `${order.deliveryAddress}, ${order.deliveryCity}, ${order.deliveryProvince}` },
                  { label: 'Service', value: `${SERVICE_TYPE_LABELS[order.serviceType]} · ${num(order.distanceKm)} km` },
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Dispatch" />
            <div className="p-5 text-[13px]">
              {activeDispatch ? (
                <Link href={`/dispatch/${activeDispatch.id}`} className="block rounded-lg p-3 ring-1 ring-slate-200 hover:bg-slate-50">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{activeDispatch.dispatchNumber}</span>
                    <DispatchStatusBadge status={activeDispatch.status} />
                  </div>
                  <p className="mt-1 text-slate-600">
                    {activeDispatch.driver.firstName} {activeDispatch.driver.lastName} · unit {activeDispatch.driver.truckUnit}
                  </p>
                  <p className="text-slate-500">
                    → {activeDispatch.destinationCity}, {activeDispatch.destinationProvince} · {dateTime(activeDispatch.scheduledAt)}
                  </p>
                </Link>
              ) : (
                <p className="text-slate-500">{v.status === 'READY_FOR_DISPATCH' ? 'Ready — waiting for a dispatcher to assign a driver.' : 'Not yet assigned to a driver.'}</p>
              )}
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && void changeStatus(confirm.status)}
        title={confirm?.title ?? ''}
        description={confirm?.description}
        confirmLabel={confirm?.label}
        tone={confirm?.status === 'READY_FOR_DISPATCH' ? 'success' : 'primary'}
        loading={!!busy}
      >
        <Field label="Note (optional)" className="mt-4">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Recorded in the audit trail" />
        </Field>
      </ConfirmDialog>

      {receiveOpen && <ReceiveModal vehicleId={v.id} onClose={() => setReceiveOpen(false)} onDone={reload} />}
      {relocateOpen && v.warehouse && <RelocateModal vehicleId={v.id} warehouseId={v.warehouse.id} current={v.location?.code} onClose={() => setRelocateOpen(false)} onDone={(d) => setData(d)} />}
    </>
  );
}

function ReceiveModal({ vehicleId, onClose, onDone }: { vehicleId: string; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const { user } = useAuth();
  const { data: warehouses } = useApi<WarehouseRef[]>('/warehouses');
  const [warehouseId, setWarehouseId] = useState(user?.warehouse?.id ?? '');
  const effectiveWarehouse = warehouseId || warehouses?.[0]?.id || '';
  const { data: slots } = useApi<Array<{ id: string; code: string; zone: string }>>(effectiveWarehouse ? `/warehouses/${effectiveWarehouse}/available-locations` : null);
  const [locationId, setLocationId] = useState('');
  const [arrivedAt, setArrivedAt] = useState(toLocalInput(new Date()));
  const [queue, setQueue] = useState(true);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await api(`/vehicles/${vehicleId}/receive`, { method: 'POST', body: { warehouseId: effectiveWarehouse, locationId, arrivedAt: new Date(arrivedAt).toISOString(), queueForInspection: queue } });
      toast.success('Vehicle received');
      onClose();
      await onDone();
    } catch (err) {
      toast.error('Could not receive vehicle', (err as Error).message);
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Receive vehicle"
      description="Record arrival and assign a yard slot."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} disabled={!locationId} onClick={() => void save()}>
            Receive
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Terminal">
          <Select value={effectiveWarehouse} onChange={(e) => { setWarehouseId(e.target.value); setLocationId(''); }}>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Parking slot">
          <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Select slot…</option>
            {slots?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} (zone {s.zone})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Arrival date & time">
          <Input type="datetime-local" value={arrivedAt} onChange={(e) => setArrivedAt(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-[13px] text-slate-700">
          <input type="checkbox" checked={queue} onChange={(e) => setQueue(e.target.checked)} className="size-4 rounded border-slate-300 text-brand-600" />
          Queue for inspection immediately
        </label>
      </div>
    </Modal>
  );
}

function RelocateModal({ vehicleId, warehouseId, current, onClose, onDone }: { vehicleId: string; warehouseId: string; current?: string; onClose: () => void; onDone: (v: VehicleDetail) => void }) {
  const toast = useToast();
  const { data: slots } = useApi<Array<{ id: string; code: string; zone: string }>>(`/warehouses/${warehouseId}/available-locations`);
  const [locationId, setLocationId] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const updated = await api<VehicleDetail>(`/vehicles/${vehicleId}/location`, { method: 'PATCH', body: { locationId } });
      toast.success('Vehicle moved');
      onDone(updated);
      onClose();
    } catch (err) {
      toast.error('Could not move vehicle', (err as Error).message);
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Move to another slot"
      description={`Currently in ${current ?? '—'}`}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} disabled={!locationId} onClick={() => void save()}>
            Move vehicle
          </Button>
        </>
      }
    >
      <Field label="New slot">
        <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">Select a free slot…</option>
          {slots?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} (zone {s.zone})
            </option>
          ))}
        </Select>
      </Field>
    </Modal>
  );
}

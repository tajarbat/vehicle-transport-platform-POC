'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, ClipboardCheck, PackagePlus, ScanLine } from 'lucide-react';
import { SERVICE_TYPES, SERVICE_TYPE_LABELS, isVinFormatValid, type ConditionRating, type DamageEntry, type ServiceType } from '@vtp/shared';
import { CityProvinceInput } from '@/components/city-input';
import { ConditionPicker, DamageEditor, PhotoPicker } from '@/components/inspection-fields';
import { useToast } from '@/components/toast';
import { Alert, Button, Card, CardHeader, Field, Input, Mono, PageHeader, Segmented, Select, Textarea } from '@/components/ui';
import { ApiError, api, qs, type Paginated } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cx, km, money, toLocalInput } from '@/lib/format';
import { useApi, useDebounced } from '@/lib/hooks';
import type { WarehouseRef } from '@/lib/types';

interface VinCheck {
  vin: string;
  valid: boolean;
  checkDigitValid: boolean;
  make?: string;
  modelYear?: number;
  countryOfOrigin?: string;
  existing: { id: string; stockNumber: string; status: string } | null;
}
interface OrderOption {
  id: string;
  orderNumber: string;
  pickupCity: string;
  deliveryCity: string;
  deliveryProvince: string;
  vehicleCount: number;
  customer: { name: string };
}
interface CustomerOption {
  id: string;
  name: string;
  code: string;
}
interface Slot {
  id: string;
  code: string;
  zone: string;
  type: string;
}

const COLORS = ['Black', 'White', 'Silver', 'Grey', 'Blue', 'Red', 'Green', 'Brown', 'Beige', 'Orange', 'Yellow'];

function Section({ step, title, description, children }: { step: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2.5">
            <span className="grid size-6 place-items-center rounded-full bg-brand-600 text-[12px] font-semibold text-white">{step}</span>
            {title}
          </span>
        }
        description={description}
      />
      <div className="space-y-4 p-5">{children}</div>
    </Card>
  );
}

export default function IntakePage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();

  // Vehicle
  const [vin, setVin] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [color, setColor] = useState('');
  const [trim, setTrim] = useState('');
  const [odometer, setOdometer] = useState('');
  const debouncedVin = useDebounced(vin.trim().toUpperCase(), 350);
  const vinReady = debouncedVin.length === 17 && isVinFormatValid(debouncedVin);
  const { data: vinCheck } = useApi<VinCheck>(vinReady ? `/vehicles/vin/${debouncedVin}` : null);

  useEffect(() => {
    if (!vinCheck?.valid) return;
    if (vinCheck.make && !make) setMake(vinCheck.make);
    if (vinCheck.modelYear && !year) setYear(String(vinCheck.modelYear));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vinCheck]);

  // Transport order
  const [orderMode, setOrderMode] = useState<'existing' | 'new'>('existing');
  const [orderId, setOrderId] = useState('');
  const { data: orders } = useApi<Paginated<OrderOption>>(`/orders${qs({ status: 'BOOKED,IN_PROGRESS', pageSize: 100, sortOrder: 'desc' })}`);
  const { data: customers } = useApi<Paginated<CustomerOption>>('/customers?pageSize=100');
  const [newOrder, setNewOrder] = useState({
    customerId: '',
    serviceType: 'OPEN_CARRIER' as ServiceType,
    pickupAddress: '',
    pickupCity: '',
    pickupProvince: 'ON',
    deliveryAddress: '',
    deliveryCity: '',
    deliveryProvince: 'AB',
    customerReference: '',
  });
  const quotePath =
    orderMode === 'new' && newOrder.pickupCity.length > 1 && newOrder.deliveryCity.length > 1
      ? `/orders/quote${qs({ pickupCity: newOrder.pickupCity, deliveryCity: newOrder.deliveryCity, serviceType: newOrder.serviceType })}`
      : null;
  const { data: quote } = useApi<{ distanceKm: number; ratePerVehicleCents: number }>(quotePath);

  // Arrival
  const [arrived, setArrived] = useState(true);
  const [arrivedAt, setArrivedAt] = useState(() => toLocalInput(new Date()));
  const [expectedAt, setExpectedAt] = useState(() => toLocalInput(new Date(Date.now() + 86_400_000)));
  const [warehouseId, setWarehouseId] = useState(user?.warehouse?.id ?? '');
  const [locationId, setLocationId] = useState('');
  const { data: warehouses } = useApi<WarehouseRef[]>('/warehouses');
  const { data: slots } = useApi<Slot[]>(warehouseId ? `/warehouses/${warehouseId}/available-locations` : null);
  useEffect(() => {
    if (!warehouseId && warehouses?.[0]) setWarehouseId(warehouses[0].id);
  }, [warehouses, warehouseId]);
  useEffect(() => setLocationId(''), [warehouseId]);
  const slotsByZone = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots ?? []) map.set(s.zone, [...(map.get(s.zone) ?? []), s]);
    return [...map.entries()];
  }, [slots]);

  // Condition
  const [condition, setCondition] = useState<ConditionRating | ''>('');
  const [keys, setKeys] = useState('2');
  const [damages, setDamages] = useState<DamageEntry[]>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [notes, setNotes] = useState('');
  const [queueForInspection, setQueueForInspection] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const validate = (): string[] => {
    const e: string[] = [];
    if (!isVinFormatValid(vin.trim())) e.push('Enter a valid 17-character VIN.');
    if (vinCheck?.existing) e.push(`VIN already registered as ${vinCheck.existing.stockNumber}.`);
    if (!make.trim() || !model.trim()) e.push('Make and model are required.');
    if (!/^\d{4}$/.test(year)) e.push('Model year is required.');
    if (!color.trim()) e.push('Colour is required.');
    if (orderMode === 'existing' && !orderId) e.push('Select the transport order.');
    if (orderMode === 'new') {
      if (!newOrder.customerId) e.push('Select a customer for the new order.');
      if (!newOrder.pickupAddress || !newOrder.pickupCity || !newOrder.deliveryAddress || !newOrder.deliveryCity) e.push('Pickup and delivery addresses are required.');
    }
    if (arrived && (!warehouseId || !locationId)) e.push('Assign a terminal and parking slot.');
    return e;
  };

  const submit = async () => {
    const problems = validate();
    setErrors(problems);
    if (problems.length) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        vin: vin.trim().toUpperCase(),
        make: make.trim(),
        model: model.trim(),
        year: Number(year),
        color: color.trim(),
        trim: trim.trim() || undefined,
        odometerKm: odometer ? Number(odometer) : undefined,
        ...(orderMode === 'existing'
          ? { transportOrderId: orderId }
          : { newOrder: { ...newOrder, customerReference: newOrder.customerReference || undefined } }),
        arrived,
        ...(arrived
          ? {
              arrivedAt: new Date(arrivedAt).toISOString(),
              warehouseId,
              locationId,
              conditionSummary: condition || undefined,
              keysCount: keys ? Number(keys) : undefined,
              damages,
              intakeNotes: notes.trim() || undefined,
              queueForInspection,
            }
          : { expectedAt: new Date(expectedAt).toISOString(), intakeNotes: notes.trim() || undefined, queueForInspection: false }),
      };
      const created = await api<{ id: string; stockNumber: string; orderNumber: string; arrivalInspectionId: string | null }>('/vehicles', { method: 'POST', body });
      if (photos.length && created.arrivalInspectionId) {
        const form = new FormData();
        photos.forEach((p) => form.append('photos', p));
        form.append('caption', 'Arrival walk-around');
        try {
          await api(`/inspections/${created.arrivalInspectionId}/photos`, { method: 'POST', body: form });
        } catch (err) {
          toast.error('Vehicle saved, but photo upload failed', (err as Error).message);
        }
      }
      toast.success(`${created.stockNumber} registered`, arrived ? `Received on ${created.orderNumber}${queueForInspection ? ' and queued for inspection' : ''}.` : `Pre-alert created on ${created.orderNumber}.`);
      router.push(`/warehouse/inventory/${created.id}`);
    } catch (err) {
      setErrors(err instanceof ApiError && err.details ? err.details : [(err as Error).message]);
      setSubmitting(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const selectedOrder = orders?.data.find((o) => o.id === orderId);

  return (
    <>
      <PageHeader title="Vehicle intake" description="Register an incoming vehicle, assign its yard slot and capture its arrival condition." back={{ href: '/warehouse', label: 'Terminal overview' }} />

      {errors.length > 0 && (
        <div className="mb-5">
          <Alert tone="danger" title="Please fix the following">
            <ul className="mt-1 list-disc pl-5">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Section step={1} title="Vehicle identification" description="Enter the VIN — make and model year are decoded automatically.">
            <Field label="VIN" required hint="17 characters; letters I, O and Q are never used.">
              <div className="relative">
                <ScanLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                <Input value={vin} onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17))} className="pl-9 font-mono tracking-wider" placeholder="2HGFE2F59SH123456" maxLength={17} autoFocus />
                <span className="absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-slate-400 tabular">{vin.length}/17</span>
              </div>
            </Field>
            {vinReady && vinCheck && (
              <div className="flex flex-wrap gap-2 text-[12.5px]">
                {vinCheck.existing ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-red-50 px-2 py-1 text-red-700">
                    <AlertTriangle className="size-3.5" /> Already registered as {vinCheck.existing.stockNumber}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-emerald-700">
                    <CheckCircle2 className="size-3.5" /> New VIN
                  </span>
                )}
                {vinCheck.make && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">{vinCheck.make}</span>}
                {vinCheck.modelYear && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">MY {vinCheck.modelYear}</span>}
                {vinCheck.countryOfOrigin && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">Built in {vinCheck.countryOfOrigin}</span>}
                {!vinCheck.checkDigitValid && (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-amber-800">
                    <AlertTriangle className="size-3.5" /> Check digit mismatch — verify against the windshield plate
                  </span>
                )}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Make" required>
                <Input value={make} onChange={(e) => setMake(e.target.value)} placeholder="Honda" />
              </Field>
              <Field label="Model" required>
                <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="CR-V" />
              </Field>
              <Field label="Year" required>
                <Input value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="2026" inputMode="numeric" />
              </Field>
              <Field label="Colour" required>
                <Input value={color} onChange={(e) => setColor(e.target.value)} list="colors" placeholder="Lunar Silver Metallic" />
              </Field>
              <datalist id="colors">
                {COLORS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <Field label="Trim">
                <Input value={trim} onChange={(e) => setTrim(e.target.value)} placeholder="EX-L" />
              </Field>
              <Field label="Odometer (km)">
                <Input value={odometer} onChange={(e) => setOdometer(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="12" />
              </Field>
            </div>
          </Section>

          <Section step={2} title="Customer & transport order" description="Attach to an open order, or book a new one for this vehicle.">
            <Segmented
              value={orderMode}
              onChange={setOrderMode}
              options={[
                { value: 'existing', label: 'Existing order' },
                { value: 'new', label: 'New order' },
              ]}
            />
            {orderMode === 'existing' ? (
              <Field label="Transport order" required>
                <Select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                  <option value="">Select an open order…</option>
                  {orders?.data.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} · {o.customer.name} · {o.pickupCity} → {o.deliveryCity}, {o.deliveryProvince} ({o.vehicleCount} veh.)
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Customer" required>
                    <Select value={newOrder.customerId} onChange={(e) => setNewOrder({ ...newOrder, customerId: e.target.value })}>
                      <option value="">Select customer…</option>
                      {customers?.data.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Service">
                    <Select value={newOrder.serviceType} onChange={(e) => setNewOrder({ ...newOrder, serviceType: e.target.value as ServiceType })}>
                      {SERVICE_TYPES.map((s) => (
                        <option key={s} value={s}>
                          {SERVICE_TYPE_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                    <p className="text-[12px] font-semibold tracking-wide text-slate-500 uppercase">Pickup</p>
                    <Input value={newOrder.pickupAddress} onChange={(e) => setNewOrder({ ...newOrder, pickupAddress: e.target.value })} placeholder="Street address" aria-label="Pickup address" />
                    <CityProvinceInput label="Pickup" city={newOrder.pickupCity} province={newOrder.pickupProvince} onChange={(v) => setNewOrder({ ...newOrder, pickupCity: v.city, pickupProvince: v.province })} />
                  </div>
                  <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                    <p className="text-[12px] font-semibold tracking-wide text-slate-500 uppercase">Delivery</p>
                    <Input value={newOrder.deliveryAddress} onChange={(e) => setNewOrder({ ...newOrder, deliveryAddress: e.target.value })} placeholder="Street address" aria-label="Delivery address" />
                    <CityProvinceInput label="Delivery" city={newOrder.deliveryCity} province={newOrder.deliveryProvince} onChange={(v) => setNewOrder({ ...newOrder, deliveryCity: v.city, deliveryProvince: v.province })} />
                  </div>
                </div>
                <Field label="Customer reference / PO">
                  <Input value={newOrder.customerReference} onChange={(e) => setNewOrder({ ...newOrder, customerReference: e.target.value })} placeholder="PO-12345" />
                </Field>
                {quote && (
                  <p className="rounded-lg bg-brand-50 px-3 py-2 text-[13px] text-brand-900">
                    Estimated route <strong>{km(quote.distanceKm)}</strong> · line-haul rate <strong>{money(quote.ratePerVehicleCents)}</strong> per vehicle (before fuel surcharge and tax)
                  </p>
                )}
              </div>
            )}
          </Section>

          <Section step={3} title="Arrival & yard location" description="Record the arrival time and park the vehicle in a free slot.">
            <Segmented
              value={arrived ? 'arrived' : 'expected'}
              onChange={(v) => setArrived(v === 'arrived')}
              options={[
                { value: 'arrived', label: 'Vehicle is on site' },
                { value: 'expected', label: 'Pre-alert (expected)' },
              ]}
            />
            {arrived ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Arrival date & time" required>
                  <Input type="datetime-local" value={arrivedAt} onChange={(e) => setArrivedAt(e.target.value)} max={toLocalInput(new Date())} />
                </Field>
                <Field label="Terminal" required>
                  <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                    {warehouses?.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Parking slot" required hint={slots ? `${slots.length} free slots` : undefined}>
                  <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                    <option value="">Select slot…</option>
                    {slotsByZone.map(([zone, list]) => (
                      <optgroup key={zone} label={zone === 'INS' ? 'Inspection bays' : `Zone ${zone} · ${list[0]?.type.toLowerCase().replace('_', ' ')}`}>
                        {list.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : (
              <Field label="Expected arrival" className="max-w-xs">
                <Input type="datetime-local" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
              </Field>
            )}
          </Section>

          <Section step={4} title="Arrival condition & photos" description="Gate walk-around: overall condition, visible damage and photographs.">
            {arrived ? (
              <>
                <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                  <Field label="Overall exterior condition">
                    <ConditionPicker name="condition" value={condition} onChange={setCondition} />
                  </Field>
                  <Field label="Keys received">
                    <Input value={keys} onChange={(e) => setKeys(e.target.value.replace(/\D/g, '').slice(0, 1))} inputMode="numeric" />
                  </Field>
                </div>
                <div>
                  <p className="mb-1.5 text-[13px] font-medium text-slate-700">Damage noted at arrival</p>
                  <DamageEditor value={damages} onChange={setDamages} />
                </div>
                <div>
                  <p className="mb-1.5 text-[13px] font-medium text-slate-700">Photographs</p>
                  <PhotoPicker files={photos} onChange={setPhotos} />
                </div>
              </>
            ) : (
              <p className="text-[13px] text-slate-500">Condition and photos are captured when the vehicle is received.</p>
            )}
            <Field label="Notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Carrier BOL reference, keys, aftermarket items, special handling…" maxLength={2000} />
            </Field>
          </Section>
        </div>

        <div className="xl:sticky xl:top-24 xl:self-start">
          <Card>
            <CardHeader title="Summary" />
            <div className="space-y-3 p-5 text-[13px]">
              <div>
                <p className="text-slate-500">Vehicle</p>
                <p className="font-medium text-slate-900">{[year, make, model].filter(Boolean).join(' ') || '—'}</p>
                {vin && <Mono className="text-slate-500">{vin}</Mono>}
              </div>
              <div>
                <p className="text-slate-500">Transport order</p>
                <p className="font-medium text-slate-900">
                  {orderMode === 'existing'
                    ? selectedOrder
                      ? `${selectedOrder.orderNumber} · ${selectedOrder.customer.name}`
                      : '—'
                    : newOrder.pickupCity && newOrder.deliveryCity
                      ? `New: ${newOrder.pickupCity} → ${newOrder.deliveryCity}`
                      : 'New order'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Status after save</p>
                <p className="font-medium text-slate-900">{arrived ? (queueForInspection ? 'Awaiting Inspection' : 'Arrived') : 'Expected'}</p>
              </div>
              {arrived && (
                <label className={cx('flex items-start gap-2.5 rounded-lg p-3 ring-1', queueForInspection ? 'bg-brand-50/60 ring-brand-200' : 'ring-slate-200')}>
                  <input type="checkbox" checked={queueForInspection} onChange={(e) => setQueueForInspection(e.target.checked)} className="mt-0.5 size-4 rounded border-slate-300 text-brand-600" />
                  <span>
                    <span className="flex items-center gap-1.5 font-medium text-slate-900">
                      <ClipboardCheck className="size-4 text-brand-600" /> Queue for inspection
                    </span>
                    <span className="text-slate-500">Moves the vehicle straight to Awaiting Inspection.</span>
                  </span>
                </label>
              )}
              <Button variant="primary" className="w-full" loading={submitting} onClick={() => void submit()} icon={<PackagePlus className="size-4" />}>
                {arrived ? 'Register & receive vehicle' : 'Create pre-alert'}
              </Button>
              {photos.length > 0 && <p className="text-center text-[12px] text-slate-500">{photos.length} photo(s) will upload after saving.</p>}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

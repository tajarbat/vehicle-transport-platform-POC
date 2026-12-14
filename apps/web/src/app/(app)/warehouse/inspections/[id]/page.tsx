'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, Save, Upload, XCircle } from 'lucide-react';
import { STANDARD_ACCESSORIES, type ConditionRating, type DamageEntry } from '@vtp/shared';
import { ConditionPicker, DamageEditor, PhotoGallery, PhotoPicker } from '@/components/inspection-fields';
import { useToast } from '@/components/toast';
import { Alert, Button, Card, CardHeader, ConfirmDialog, ErrorState, Field, Input, Mono, PageHeader, PageLoading, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { cx, dateTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { Inspection, Photo } from '@/lib/types';

interface InspectionDetail extends Inspection {
  vehicle: {
    id: string;
    stockNumber: string;
    vin: string;
    year: number;
    make: string;
    model: string;
    color: string;
    transportOrder: { orderNumber: string; customer: { name: string } };
    warehouse: { name: string } | null;
    location: { code: string } | null;
  };
}

export default function InspectionFormPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useApi<InspectionDetail>(`/inspections/${id}`);

  const [exterior, setExterior] = useState<ConditionRating | ''>('');
  const [interior, setInterior] = useState<ConditionRating | ''>('');
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState('');
  const [keys, setKeys] = useState('');
  const [damages, setDamages] = useState<DamageEntry[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [markReady, setMarkReady] = useState(true);
  const [busy, setBusy] = useState<'save' | 'complete' | 'cancel' | 'upload' | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!data || hydrated) return;
    setExterior(data.exteriorCondition ?? '');
    setInterior(data.interiorCondition ?? '');
    setOdometer(data.odometerKm?.toString() ?? '');
    setFuel(data.fuelLevelPct?.toString() ?? '');
    setKeys(data.keysCount?.toString() ?? '');
    setDamages(data.damages ?? []);
    setMissing(data.missingAccessories ?? []);
    setNotes(data.notes ?? '');
    setHydrated(true);
  }, [data, hydrated]);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <PageLoading />;
  const readOnly = data.status !== 'IN_PROGRESS';
  const v = data.vehicle;

  const payload = () => ({
    exteriorCondition: exterior || undefined,
    interiorCondition: interior || undefined,
    odometerKm: odometer ? Number(odometer) : undefined,
    fuelLevelPct: fuel ? Number(fuel) : undefined,
    keysCount: keys ? Number(keys) : undefined,
    damages,
    missingAccessories: missing,
    notes: notes.trim() || undefined,
  });

  const uploadPhotos = async () => {
    if (!newPhotos.length) return;
    const form = new FormData();
    newPhotos.forEach((p) => form.append('photos', p));
    const updated = await api<InspectionDetail>(`/inspections/${id}/photos`, { method: 'POST', body: form });
    setData(updated);
    setNewPhotos([]);
  };

  const save = async () => {
    setBusy('save');
    try {
      await api(`/inspections/${id}`, { method: 'PATCH', body: payload() });
      await uploadPhotos();
      toast.success('Draft saved');
    } catch (err) {
      toast.error('Could not save', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const complete = async () => {
    const issues: string[] = [];
    if (!exterior) issues.push('Rate the exterior condition.');
    if (!interior) issues.push('Rate the interior condition.');
    setProblems(issues);
    if (issues.length) return;
    setBusy('complete');
    try {
      await uploadPhotos();
      await api(`/inspections/${id}/complete`, { method: 'POST', body: { ...payload(), markReady } });
      toast.success('Inspection completed', markReady ? `${v.stockNumber} is now ready for dispatch.` : `${v.stockNumber} marked inspection completed.`);
      router.push(`/warehouse/inventory/${v.id}`);
    } catch (err) {
      toast.error('Could not complete inspection', (err as Error).message);
      setBusy(null);
    }
  };

  const cancel = async () => {
    setBusy('cancel');
    try {
      await api(`/inspections/${id}/cancel`, { method: 'POST' });
      toast.info('Inspection cancelled', 'The vehicle is back in the inspection queue.');
      router.push('/warehouse/inspections');
    } catch (err) {
      toast.error('Could not cancel', (err as Error).message);
      setBusy(null);
    }
  };

  const removePhoto = async (p: Photo) => {
    try {
      await api(`/inspections/${id}/photos/${p.id}`, { method: 'DELETE' });
      setData({ ...data, photos: data.photos.filter((x) => x.id !== p.id) });
    } catch (err) {
      toast.error('Could not delete photo', (err as Error).message);
    }
  };

  return (
    <>
      <PageHeader
        back={{ href: `/warehouse/inventory/${v.id}`, label: `${v.stockNumber}` }}
        title={`Inspection · ${v.year} ${v.make} ${v.model}`}
        description={`${v.color} · ${v.transportOrder.customer.name} · ${v.transportOrder.orderNumber}`}
        meta={
          <span className="text-[13px] text-slate-500">
            VIN <Mono className="text-slate-700">{v.vin}</Mono> · {v.warehouse?.name ?? '—'} slot {v.location?.code ?? '—'} · started {dateTime(data.startedAt)}
          </span>
        }
        actions={
          !readOnly && (
            <Button variant="danger" icon={<XCircle className="size-4" />} onClick={() => setConfirmCancel(true)}>
              Cancel inspection
            </Button>
          )
        }
      />

      {readOnly && (
        <div className="mb-5">
          <Alert tone="success" title="Inspection completed">
            Completed {dateTime(data.completedAt)}. Completed inspections are read-only.
          </Alert>
        </div>
      )}
      {problems.length > 0 && (
        <div className="mb-5">
          <Alert tone="danger" title="Required before completing">
            {problems.join(' ')}
          </Alert>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Condition" description="Rate the vehicle’s exterior and interior" />
            <div className="grid gap-5 p-5 md:grid-cols-2">
              <Field label="Exterior condition" required>
                <ConditionPicker name="exterior" value={exterior} onChange={(c) => !readOnly && setExterior(c)} />
              </Field>
              <Field label="Interior condition" required>
                <ConditionPicker name="interior" value={interior} onChange={(c) => !readOnly && setInterior(c)} />
              </Field>
              <div className="grid grid-cols-3 gap-3 md:col-span-2">
                <Field label="Odometer (km)">
                  <Input value={odometer} disabled={readOnly} inputMode="numeric" onChange={(e) => setOdometer(e.target.value.replace(/\D/g, ''))} />
                </Field>
                <Field label="Fuel / charge (%)">
                  <Input value={fuel} disabled={readOnly} inputMode="numeric" onChange={(e) => setFuel(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                </Field>
                <Field label="Keys">
                  <Input value={keys} disabled={readOnly} inputMode="numeric" onChange={(e) => setKeys(e.target.value.replace(/\D/g, '').slice(0, 1))} />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Damage" description="Record every existing scratch, dent or chip before transport" />
            <div className="p-5">
              <DamageEditor value={damages} onChange={setDamages} disabled={readOnly} />
            </div>
          </Card>

          <Card>
            <CardHeader title="Missing accessories" description="Tick anything that should be with the vehicle but is not" />
            <div className="grid gap-2 p-5 sm:grid-cols-3">
              {STANDARD_ACCESSORIES.map((a) => {
                const checked = missing.includes(a);
                return (
                  <label key={a} className={cx('flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] ring-1 ring-inset', checked ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'text-slate-700 ring-slate-200', !readOnly && 'cursor-pointer')}>
                    <input type="checkbox" disabled={readOnly} checked={checked} onChange={(e) => setMissing(e.target.checked ? [...missing, a] : missing.filter((m) => m !== a))} className="size-4 rounded border-slate-300 text-amber-600" />
                    {a}
                  </label>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Photographs" description="All four corners, odometer, VIN plate and every damage item" />
            <div className="space-y-4 p-5">
              <PhotoGallery photos={data.photos} onRemove={readOnly ? undefined : (p) => void removePhoto(p)} />
              {!readOnly && (
                <>
                  <PhotoPicker files={newPhotos} onChange={setNewPhotos} max={12} />
                  {newPhotos.length > 0 && (
                    <Button
                      size="sm"
                      icon={<Upload className="size-3.5" />}
                      loading={busy === 'upload'}
                      onClick={async () => {
                        setBusy('upload');
                        try {
                          await uploadPhotos();
                          toast.success('Photos uploaded');
                        } catch (err) {
                          toast.error('Upload failed', (err as Error).message);
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      Upload {newPhotos.length} photo{newPhotos.length > 1 ? 's' : ''} now
                    </Button>
                  )}
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Inspector notes" />
            <div className="p-5">
              <Textarea value={notes} disabled={readOnly} onChange={(e) => setNotes(e.target.value)} rows={4} maxLength={4000} placeholder="Overall observations, aftermarket equipment, warning lights…" />
            </div>
          </Card>
        </div>

        {!readOnly && (
          <div className="xl:sticky xl:top-24 xl:self-start">
            <Card>
              <CardHeader title="Finish inspection" />
              <div className="space-y-3 p-5 text-[13px]">
                <ul className="space-y-1.5 text-slate-600">
                  <li className="flex justify-between">
                    <span>Exterior / interior</span>
                    <span className="font-medium text-slate-900">{exterior && interior ? 'Rated' : 'Required'}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Damage items</span>
                    <span className="font-medium text-slate-900 tabular">{damages.length}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Missing accessories</span>
                    <span className="font-medium text-slate-900 tabular">{missing.length}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Photos</span>
                    <span className="font-medium text-slate-900 tabular">{data.photos.length + newPhotos.length}</span>
                  </li>
                </ul>
                <label className="flex items-start gap-2.5 rounded-lg bg-emerald-50/60 p-3 ring-1 ring-emerald-200">
                  <input type="checkbox" checked={markReady} onChange={(e) => setMarkReady(e.target.checked)} className="mt-0.5 size-4 rounded border-slate-300 text-emerald-600" />
                  <span>
                    <span className="block font-medium text-slate-900">Release to dispatch</span>
                    <span className="text-slate-500">Set status to Ready for Dispatch on completion.</span>
                  </span>
                </label>
                <Button variant="success" className="w-full" loading={busy === 'complete'} icon={<CheckCircle2 className="size-4" />} onClick={() => void complete()}>
                  Complete inspection
                </Button>
                <Button className="w-full" loading={busy === 'save'} icon={<Save className="size-4" />} onClick={() => void save()}>
                  Save draft
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => void cancel()}
        title="Cancel this inspection?"
        description="The draft and any uploaded photos are discarded and the vehicle returns to the inspection queue."
        confirmLabel="Cancel inspection"
        tone="danger"
        loading={busy === 'cancel'}
      />
    </>
  );
}

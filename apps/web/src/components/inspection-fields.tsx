'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { CONDITION_LABELS, CONDITION_RATINGS, DAMAGE_AREAS, DAMAGE_SEVERITIES, DAMAGE_TYPES, type ConditionRating, type DamageEntry } from '@vtp/shared';
import { mediaUrl } from '@/lib/api';
import { cx } from '@/lib/format';
import type { Photo } from '@/lib/types';
import { Badge, Button, Input, Select } from './ui';

export function ConditionPicker({ value, onChange, name }: { value: ConditionRating | '' | null; onChange: (v: ConditionRating) => void; name: string }) {
  const tones: Record<ConditionRating, string> = {
    EXCELLENT: 'peer-checked:bg-emerald-600 peer-checked:text-white peer-checked:ring-emerald-600',
    GOOD: 'peer-checked:bg-brand-600 peer-checked:text-white peer-checked:ring-brand-600',
    FAIR: 'peer-checked:bg-amber-500 peer-checked:text-white peer-checked:ring-amber-500',
    POOR: 'peer-checked:bg-red-600 peer-checked:text-white peer-checked:ring-red-600',
  };
  return (
    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={name}>
      {CONDITION_RATINGS.map((c) => (
        <label key={c} className="relative">
          <input type="radio" name={name} value={c} checked={value === c} onChange={() => onChange(c)} className="peer sr-only" />
          <span className={cx('flex h-9 cursor-pointer items-center justify-center rounded-lg bg-white text-[13px] font-medium text-slate-700 ring-1 ring-slate-300 transition-colors ring-inset hover:bg-slate-50 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500', tones[c])}>
            {CONDITION_LABELS[c]}
          </span>
        </label>
      ))}
    </div>
  );
}

const SEVERITY_TONE = { MINOR: 'neutral', MODERATE: 'warning', MAJOR: 'danger' } as const;

export function DamageEditor({ value, onChange, disabled }: { value: DamageEntry[]; onChange: (v: DamageEntry[]) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<DamageEntry>({ area: DAMAGE_AREAS[0], type: DAMAGE_TYPES[0], severity: 'MINOR', note: '' });
  const add = () => {
    onChange([...value, { ...draft, note: draft.note?.trim() || undefined }]);
    setDraft((d) => ({ ...d, note: '' }));
  };
  return (
    <div>
      {value.length > 0 ? (
        <ul className="mb-3 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
          {value.map((d, i) => (
            <li key={`${d.area}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
              <Badge tone={SEVERITY_TONE[d.severity]}>{d.severity.toLowerCase()}</Badge>
              <span className="font-medium text-slate-800">{d.area}</span>
              <span className="text-slate-500">· {d.type}</span>
              {d.note && <span className="truncate text-slate-500">— {d.note}</span>}
              {!disabled && (
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="ml-auto rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${d.area} damage`}>
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] text-slate-500">No damage recorded.</p>
      )}
      {!disabled && (
        <div className="grid gap-2 sm:grid-cols-[1.3fr_1fr_0.9fr_1.4fr_auto]">
          <Select value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value })} aria-label="Damage area">
            {DAMAGE_AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
          <Select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} aria-label="Damage type">
            {DAMAGE_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
          <Select value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value as DamageEntry['severity'] })} aria-label="Severity">
            {DAMAGE_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
          <Input value={draft.note ?? ''} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Note (optional)" maxLength={240} aria-label="Damage note" />
          <Button onClick={add} icon={<Plus className="size-4" />}>
            Add
          </Button>
        </div>
      )}
    </div>
  );
}

/** Local file picker with previews (files are uploaded by the parent after save). */
export function PhotoPicker({ files, onChange, max = 12 }: { files: File[]; onChange: (f: File[]) => void; max?: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        multiple
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          onChange([...files, ...picked].slice(0, max));
          e.target.value = '';
        }}
      />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {previews.map((src, i) => (
          <div key={src} className="group relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={files[i]?.name ?? 'Selected photo'} className="size-full object-cover" />
            <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="absolute top-1 right-1 rounded-full bg-slate-900/70 p-1 text-white opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Remove photo">
              <X className="size-3" />
            </button>
          </div>
        ))}
        {files.length < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-[12px] font-medium text-slate-500 hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-600"
          >
            <ImagePlus className="size-5" />
            Add photos
          </button>
        )}
      </div>
      <p className="mt-2 text-[12px] text-slate-500">JPEG, PNG, WebP or HEIC · up to {max} photos, 8 MB each.</p>
    </div>
  );
}

export function PhotoGallery({ photos, onRemove }: { photos: Photo[]; onRemove?: (p: Photo) => void }) {
  const [open, setOpen] = useState<Photo | null>(null);
  if (!photos.length)
    return (
      <p className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] text-slate-500">
        <Camera className="size-4" /> No photos attached.
      </p>
    );
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {photos.map((p) => (
          <div key={p.id} className="group relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
            <button type="button" onClick={() => setOpen(p)} className="size-full" aria-label={`View ${p.fileName}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(p.url)} alt={p.caption ?? p.fileName} className="size-full object-cover transition-transform group-hover:scale-105" loading="lazy" />
            </button>
            {onRemove && (
              <button type="button" onClick={() => onRemove(p)} className="absolute top-1 right-1 rounded-full bg-slate-900/70 p-1 text-white opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Delete photo">
                <Trash2 className="size-3" />
              </button>
            )}
          </div>
        ))}
      </div>
      {open && (
        <div className="animate-fade-in fixed inset-0 z-50 grid place-items-center bg-slate-950/85 p-6" onClick={() => setOpen(null)} role="dialog" aria-label="Photo preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaUrl(open.url)} alt={open.caption ?? open.fileName} className="max-h-[85vh] max-w-full rounded-lg shadow-pop" />
          <button type="button" className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Close preview">
            <X className="size-5" />
          </button>
        </div>
      )}
    </>
  );
}

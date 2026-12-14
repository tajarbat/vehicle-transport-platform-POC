'use client';

import { useState } from 'react';
import { cx } from '@/lib/format';

/**
 * Chart primitives following the reference data-viz palette:
 * series-1 blue / series-2 orange (fixed order), thin marks with 4px rounded
 * data-ends on the baseline, 2px gaps, recessive grid, legend + hover tooltip.
 */

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
}

const SERIES_COLORS = ['var(--color-series-1)', 'var(--color-series-2)'];

function niceMax(value: number): number {
  if (value <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10;
  return step * pow;
}

export function Legend({ series }: { series: SeriesDef[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-600">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/** Grouped column chart (≤ 2 series) with a per-group hover tooltip. */
export function ColumnChart<T extends Record<string, unknown>>({
  data,
  series,
  xKey,
  formatX,
  formatY = (v) => String(v),
  height = 220,
  ariaLabel,
}: {
  data: T[];
  series: Array<{ key: keyof T & string; label: string }>;
  xKey: keyof T & string;
  formatX: (value: T[keyof T]) => string;
  formatY?: (value: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const defs: SeriesDef[] = series.map((s, i) => ({ ...s, color: SERIES_COLORS[i] ?? SERIES_COLORS[0]! }));
  const max = niceMax(Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const labelEvery = data.length > 10 ? 2 : 1;

  return (
    <figure aria-label={ariaLabel}>
      <div className="mb-3 flex justify-end">
        <Legend series={defs} />
      </div>
      <div className="flex gap-2">
        <div className="relative w-12 shrink-0 text-right text-[11px] text-slate-400 tabular" style={{ height }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `${(t / max) * 100}%`, transform: 'translateY(50%)' }}>
              {formatY(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          <div className="relative" style={{ height }}>
            {ticks.map((t) => (
              <div key={t} className={cx('absolute inset-x-0 border-t', t === 0 ? 'border-slate-300' : 'border-chart-grid')} style={{ bottom: `${(t / max) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end">
              {data.map((d, i) => (
                <div
                  key={i}
                  className={cx('relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-sm', hover === i && 'bg-slate-100/70')}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  aria-label={`${formatX(d[xKey])}: ${defs.map((s) => `${s.label} ${formatY(Number(d[s.key]) || 0)}`).join(', ')}`}
                >
                  {defs.map((s) => {
                    const v = Number(d[s.key]) || 0;
                    return (
                      <div
                        key={s.key}
                        className="w-full max-w-[14px] rounded-t-[4px] transition-[height]"
                        style={{ height: `${(v / max) * 100}%`, minHeight: v > 0 ? 2 : 0, background: s.color }}
                      />
                    );
                  })}
                  {hover === i && (
                    <div
                      className={cx(
                        'pointer-events-none absolute bottom-full z-10 mb-2 w-max rounded-lg bg-slate-900 px-3 py-2 text-[12px] text-white shadow-pop',
                        i > data.length * 0.6 ? 'right-0' : i < data.length * 0.3 ? 'left-0' : 'left-1/2 -translate-x-1/2',
                      )}
                      role="tooltip"
                    >
                      <p className="mb-1 font-semibold">{formatX(d[xKey])}</p>
                      {defs.map((s) => (
                        <p key={s.key} className="flex items-center gap-2 tabular">
                          <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                          <span className="text-slate-300">{s.label}</span>
                          <span className="ml-auto pl-3 font-medium">{formatY(Number(d[s.key]) || 0)}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex text-[11px] text-slate-400">
            {data.map((d, i) => (
              <span key={i} className="flex-1 text-center whitespace-nowrap">
                {i % labelEvery === 0 ? formatX(d[xKey]) : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}

/** Horizontal bars for a single measure across categories, direct-labelled. */
export function BarList({ items, formatValue = (v) => String(v), color = 'var(--color-series-1)' }: {
  items: Array<{ key: string; label: React.ReactNode; value: number; href?: string }>;
  formatValue?: (v: number) => string;
  color?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.key} className="group grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-[13px]" title={`${formatValue(item.value)}`}>
          <span className="truncate text-slate-600">{item.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-slate-100">
            <span className="block h-full rounded-r-[4px] transition-[width] group-hover:opacity-80" style={{ width: `${(item.value / max) * 100}%`, background: color }} />
          </span>
          <span className="w-16 text-right font-medium text-slate-900 tabular">{formatValue(item.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Capacity meter with explicit label (never colour alone). */
export function Meter({ value, max, label, sublabel }: { value: number; max: number; label: React.ReactNode; sublabel?: React.ReactNode }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  const tone = pct >= 90 ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-[var(--color-series-1)]';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-medium text-slate-800">{label}</span>
        <span className="text-slate-500 tabular">
          <span className="font-semibold text-slate-900">{value}</span> / {max} · {pct}%
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={typeof label === 'string' ? label : 'Capacity'}>
        <div className={cx('h-full rounded-r-[4px]', tone)} style={{ width: `${pct}%` }} />
      </div>
      {sublabel && <p className="mt-1 text-[11.5px] text-slate-500">{sublabel}</p>}
    </div>
  );
}

/** Stacked horizontal proportion bar with legend (for compositions such as driver status). */
export function ProportionBar({ parts }: { parts: Array<{ key: string; label: string; value: number; className: string }> }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div>
      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div key={p.key} className={cx('h-full first:rounded-l-full last:rounded-r-full', p.className)} style={{ width: `${(p.value / Math.max(total, 1)) * 100}%` }} title={`${p.label}: ${p.value}`} />
          ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-600">
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1.5">
            <span className={cx('size-2.5 rounded-[3px]', p.className)} />
            {p.label} <span className="font-semibold text-slate-900 tabular">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

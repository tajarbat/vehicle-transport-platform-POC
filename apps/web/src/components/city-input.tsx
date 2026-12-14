'use client';

import { useId } from 'react';
import { CITIES, PROVINCES, PROVINCE_CODES, findCity } from '@vtp/shared';
import { Input, Select } from './ui';

/** City field with network-city suggestions; picking a known city fills the province. */
export function CityProvinceInput({ city, province, onChange, label }: {
  city: string;
  province: string;
  onChange: (v: { city: string; province: string }) => void;
  label: string;
}) {
  const listId = useId();
  return (
    <div className="grid grid-cols-[1fr_5.5rem] gap-2">
      <Input
        list={listId}
        value={city}
        placeholder="City"
        aria-label={`${label} city`}
        onChange={(e) => {
          const match = findCity(e.target.value);
          onChange({ city: e.target.value, province: match ? match.province : province });
        }}
      />
      <datalist id={listId}>
        {CITIES.map((c) => (
          <option key={c.name} value={c.name}>
            {c.province}
          </option>
        ))}
      </datalist>
      <Select value={province} onChange={(e) => onChange({ city, province: e.target.value })} aria-label={`${label} province`}>
        {PROVINCE_CODES.map((p) => (
          <option key={p} value={p} title={PROVINCES[p]}>
            {p}
          </option>
        ))}
      </Select>
    </div>
  );
}

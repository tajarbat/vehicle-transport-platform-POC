export const PROVINCES = {
  AB: 'Alberta',
  BC: 'British Columbia',
  MB: 'Manitoba',
  NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador',
  NS: 'Nova Scotia',
  ON: 'Ontario',
  PE: 'Prince Edward Island',
  QC: 'Quebec',
  SK: 'Saskatchewan',
} as const;
export type ProvinceCode = keyof typeof PROVINCES;
export const PROVINCE_CODES = Object.keys(PROVINCES) as ProvinceCode[];

export interface City {
  name: string;
  province: ProvinceCode;
  lat: number;
  lng: number;
}

/** Service network used for route estimates and the schematic tracking map. */
export const CITIES: readonly City[] = [
  { name: 'Toronto', province: 'ON', lat: 43.6532, lng: -79.3832 },
  { name: 'Brampton', province: 'ON', lat: 43.7315, lng: -79.7624 },
  { name: 'Mississauga', province: 'ON', lat: 43.589, lng: -79.6441 },
  { name: 'Hamilton', province: 'ON', lat: 43.2557, lng: -79.8711 },
  { name: 'Kitchener', province: 'ON', lat: 43.4516, lng: -80.4925 },
  { name: 'London', province: 'ON', lat: 42.9849, lng: -81.2453 },
  { name: 'Windsor', province: 'ON', lat: 42.3149, lng: -83.0364 },
  { name: 'Ottawa', province: 'ON', lat: 45.4215, lng: -75.6972 },
  { name: 'Kingston', province: 'ON', lat: 44.2312, lng: -76.486 },
  { name: 'Sudbury', province: 'ON', lat: 46.4917, lng: -80.993 },
  { name: 'Thunder Bay', province: 'ON', lat: 48.3809, lng: -89.2477 },
  { name: 'Montréal', province: 'QC', lat: 45.5017, lng: -73.5673 },
  { name: 'Laval', province: 'QC', lat: 45.6066, lng: -73.7124 },
  { name: 'Québec City', province: 'QC', lat: 46.8139, lng: -71.208 },
  { name: 'Sherbrooke', province: 'QC', lat: 45.4042, lng: -71.8929 },
  { name: 'Winnipeg', province: 'MB', lat: 49.8951, lng: -97.1384 },
  { name: 'Regina', province: 'SK', lat: 50.4452, lng: -104.6189 },
  { name: 'Saskatoon', province: 'SK', lat: 52.1332, lng: -106.67 },
  { name: 'Calgary', province: 'AB', lat: 51.0447, lng: -114.0719 },
  { name: 'Edmonton', province: 'AB', lat: 53.5461, lng: -113.4938 },
  { name: 'Red Deer', province: 'AB', lat: 52.2681, lng: -113.8112 },
  { name: 'Kelowna', province: 'BC', lat: 49.888, lng: -119.496 },
  { name: 'Vancouver', province: 'BC', lat: 49.2827, lng: -123.1207 },
  { name: 'Surrey', province: 'BC', lat: 49.1913, lng: -122.849 },
  { name: 'Victoria', province: 'BC', lat: 48.4284, lng: -123.3656 },
  { name: 'Moncton', province: 'NB', lat: 46.0878, lng: -64.7782 },
  { name: 'Halifax', province: 'NS', lat: 44.6488, lng: -63.5752 },
];

export function findCity(name: string): City | undefined {
  const needle = normalize(name);
  return CITIES.find((c) => normalize(c.name) === needle);
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

const EARTH_RADIUS_KM = 6371;
/** Typical ratio of highway distance to great-circle distance across Canada. */
const ROAD_FACTOR = 1.22;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Estimated road distance between two network cities (falls back to 500 km for unknown cities). */
export function estimateRoadKm(fromCity: string, toCity: string): number {
  const a = findCity(fromCity);
  const b = findCity(toCity);
  if (!a || !b) return 500;
  return Math.max(25, Math.round(haversineKm(a, b) * ROAD_FACTOR));
}

/** Car-hauler transit estimate: ~650 km per driving day under Canadian hours-of-service rules. */
export function estimateTransitHours(distanceKm: number): number {
  const drivingDays = distanceKm / 650;
  const fullDays = Math.floor(drivingDays);
  const partialHours = (drivingDays - fullDays) * 9;
  return Math.max(2, Math.round(fullDays * 24 + partialHours + 1));
}

/** Simulated position along a straight line between two cities. */
export function interpolatePosition(fromCity: string, toCity: string, progress: number): { lat: number; lng: number } | null {
  const a = findCity(fromCity);
  const b = findCity(toCity);
  if (!a || !b) return null;
  const p = Math.min(1, Math.max(0, progress));
  return { lat: a.lat + (b.lat - a.lat) * p, lng: a.lng + (b.lng - a.lng) * p };
}

export function nearestCity(point: { lat: number; lng: number }): City {
  let best = CITIES[0] as City;
  let bestKm = Number.POSITIVE_INFINITY;
  for (const city of CITIES) {
    const km = haversineKm(point, city);
    if (km < bestKm) {
      best = city;
      bestKm = km;
    }
  }
  return best;
}

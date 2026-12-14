import { findCity, interpolatePosition, nearestCity } from '@vtp/shared';

interface TrackableDispatch {
  status: string;
  originCity: string;
  destinationCity: string;
  distanceKm: number;
  departedAt: Date | null;
  estimatedArrivalAt: Date | null;
}

export interface TrackingInfo {
  progress: number;
  remainingKm: number;
  position: { lat: number; lng: number } | null;
  nearestCity: string | null;
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  simulated: true;
}

/** Simulated tracking: position interpolated along the route by elapsed time (no real GPS). */
export function computeTracking(d: TrackableDispatch, now = Date.now()): TrackingInfo {
  let progress = 0;
  if (d.status === 'DELIVERED') progress = 1;
  else if (d.status === 'IN_TRANSIT' && d.departedAt && d.estimatedArrivalAt) {
    const total = d.estimatedArrivalAt.getTime() - d.departedAt.getTime();
    progress = total > 0 ? Math.min(0.97, Math.max(0.02, (now - d.departedAt.getTime()) / total)) : 0.5;
  }
  const position = interpolatePosition(d.originCity, d.destinationCity, progress);
  const near = position ? nearestCity(position) : null;
  const o = findCity(d.originCity);
  const t = findCity(d.destinationCity);
  return {
    progress: Math.round(progress * 1000) / 1000,
    remainingKm: Math.round(d.distanceKm * (1 - progress)),
    position,
    nearestCity: near ? `${near.name}, ${near.province}` : null,
    origin: o ? { lat: o.lat, lng: o.lng } : null,
    destination: t ? { lat: t.lat, lng: t.lng } : null,
    simulated: true,
  };
}

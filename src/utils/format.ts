import type { SpeedUnit, Vehicle, VehicleFilters, VehicleStatus } from '../types/transit';

const KMH_TO_MPH = 0.621371;

export function speedValue(kmh: number, unit: SpeedUnit): number {
  return Math.round(unit === 'mph' ? kmh * KMH_TO_MPH : kmh);
}

export function speedUnitLabel(unit: SpeedUnit): string {
  return unit === 'mph' ? 'mph' : 'km/h';
}

export function formatSpeed(kmh: number, unit: SpeedUnit): string {
  return `${speedValue(kmh, unit)} ${speedUnitLabel(unit)}`;
}

export function formatDelay(delaySec: number): string {
  const minutes = Math.round(Math.abs(delaySec) / 60);
  if (minutes < 1) return 'On time';
  return delaySec > 0 ? `${minutes} min late` : `${minutes} min early`;
}

export function formatClock(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const STATUS_META: Record<VehicleStatus, { label: string; dot: string; text: string }> = {
  active: { label: 'Active', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  delayed: { label: 'Delayed', dot: 'bg-red-400', text: 'text-red-300' },
  depot: { label: 'In Depot', dot: 'bg-slate-400', text: 'text-slate-300' },
};

export function congestionTone(index: number): { label: string; text: string; bar: string } {
  if (index < 0.25) return { label: 'Free-flowing', text: 'text-emerald-300', bar: 'bg-emerald-400' };
  if (index < 0.45) return { label: 'Moderate', text: 'text-amber-300', bar: 'bg-amber-400' };
  return { label: 'Heavy', text: 'text-red-300', bar: 'bg-red-400' };
}

export function filterVehicles(vehicles: Vehicle[], filters: VehicleFilters): Vehicle[] {
  const { routeIds, statuses } = filters;
  if (routeIds.length === 0 && statuses.length === 0) return vehicles;
  return vehicles.filter(
    (v) =>
      (routeIds.length === 0 || routeIds.includes(v.routeId)) &&
      (statuses.length === 0 || statuses.includes(v.status)),
  );
}

import type { FleetMetrics, TransitRoute, Vehicle } from '../types/transit';

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export const EMPTY_METRICS: FleetMetrics = {
  totalVehicles: 0,
  activeVehicles: 0,
  delayedVehicles: 0,
  depotVehicles: 0,
  avgSpeedKmh: 0,
  congestionIndex: 0,
};

/**
 * Congestion index = mean relative speed deficit of in-service vehicles:
 *   CI = mean(1 - v_i / v_freeflow(route_i)), clamped to [0, 1].
 */
export function computeMetrics(vehicles: Vehicle[], routes: TransitRoute[]): FleetMetrics {
  const freeFlow = new Map(routes.map((r) => [r.id, r.freeFlowKmh]));
  const inService = vehicles.filter((v) => v.status !== 'depot');

  let speedSum = 0;
  let deficitSum = 0;
  for (const v of inService) {
    speedSum += v.speedKmh;
    deficitSum += 1 - v.speedKmh / (freeFlow.get(v.routeId) ?? 30);
  }
  const n = inService.length;

  return {
    totalVehicles: vehicles.length,
    activeVehicles: n,
    delayedVehicles: vehicles.filter((v) => v.status === 'delayed').length,
    depotVehicles: vehicles.length - n,
    avgSpeedKmh: n > 0 ? speedSum / n : 0,
    congestionIndex: n > 0 ? clamp01(deficitSum / n) : 0,
  };
}

/** Per-route congestion index, keyed by route id. Routes with no in-service vehicles are omitted. */
export function computeRouteCongestion(
  vehicles: Vehicle[],
  routes: TransitRoute[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const route of routes) {
    const fleet = vehicles.filter((v) => v.routeId === route.id && v.status !== 'depot');
    if (fleet.length === 0) continue;
    const mean = fleet.reduce((sum, v) => sum + v.speedKmh, 0) / fleet.length;
    out[route.id] = clamp01(1 - mean / route.freeFlowKmh);
  }
  return out;
}

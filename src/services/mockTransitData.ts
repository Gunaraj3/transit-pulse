/**
 * Synthetic GTFS-style feed generator.
 *
 * Routes are defined by a handful of stops (approximate, illustrative coordinates around
 * Kathmandu), smoothed into a dense polyline. Vehicles move along the polyline with a speed
 * model driven by a time-varying congestion factor, producing realistic-looking telemetry:
 * slowing near stops, queueing during "rush hour" waves, and drifting schedule adherence.
 */
import type { LngLat, Stop, TransitRoute, Vehicle, VehicleType } from '../types/transit';
import { cumulativeDistances, samplePath, smoothPath } from '../utils/geo';
import { hashString } from '../utils/hash';

/** Simulation heartbeat in real milliseconds. */
export const SIM_TICK_MS = 200;
/** Simulated seconds that elapse per real second at 1x speed. */
export const SIM_TIME_SCALE = 20;

const SEGMENTS_PER_LEG = 12;
const STOP_SLOWDOWN_RADIUS_M = 150;
const DELAY_RATE = 0.5;
const DELAYED_ENTER_SEC = 180;
const DELAYED_EXIT_SEC = 90;

interface StopSeed {
  name: string;
  position: LngLat;
}

interface RouteSeed {
  id: string;
  shortName: string;
  name: string;
  color: string;
  type: VehicleType;
  freeFlowKmh: number;
  vehicles: number;
  depot: number;
  stops: StopSeed[];
}

const ROUTE_SEEDS: RouteSeed[] = [
  {
    id: 'ring-road',
    shortName: 'R1',
    name: 'Ring Road Express',
    color: '#38bdf8',
    type: 'bus',
    freeFlowKmh: 32,
    vehicles: 8,
    depot: 1,
    stops: [
      { name: 'Kalanki', position: [85.2813, 27.6935] },
      { name: 'Balaju', position: [85.305, 27.734] },
      { name: 'Gongabu', position: [85.314, 27.735] },
      { name: 'Chabahil', position: [85.348, 27.718] },
      { name: 'Koteshwor', position: [85.349, 27.678] },
      { name: 'Satdobato', position: [85.325, 27.658] },
    ],
  },
  {
    id: 'east-west',
    shortName: 'R2',
    name: 'East–West Corridor',
    color: '#f59e0b',
    type: 'bus',
    freeFlowKmh: 28,
    vehicles: 8,
    depot: 1,
    stops: [
      { name: 'Kalanki', position: [85.2813, 27.6935] },
      { name: 'Tripureshwor', position: [85.314, 27.695] },
      { name: 'Ratna Park', position: [85.316, 27.706] },
      { name: 'Baneshwor', position: [85.342, 27.689] },
      { name: 'Koteshwor', position: [85.349, 27.678] },
      { name: 'Bhaktapur', position: [85.429, 27.671] },
    ],
  },
  {
    id: 'metro',
    shortName: 'M1',
    name: 'Metro Line',
    color: '#a78bfa',
    type: 'train',
    freeFlowKmh: 48,
    vehicles: 6,
    depot: 1,
    stops: [
      { name: 'Balaju', position: [85.305, 27.734] },
      { name: 'Thamel', position: [85.31, 27.715] },
      { name: 'Ratna Park', position: [85.316, 27.706] },
      { name: 'Maitighar', position: [85.323, 27.694] },
      { name: 'Baneshwor', position: [85.342, 27.689] },
      { name: 'Airport', position: [85.359, 27.6966] },
    ],
  },
];

export function buildRoute(seed: RouteSeed): TransitRoute {
  const path = smoothPath(
    seed.stops.map((s) => s.position),
    SEGMENTS_PER_LEG,
  );
  const cumulativeM = cumulativeDistances(path);
  const stops: Stop[] = seed.stops.map((s, i) => ({
    id: `${seed.id}-s${i + 1}`,
    name: s.name,
    position: s.position,
    offsetM: cumulativeM[i * SEGMENTS_PER_LEG] ?? 0,
  }));
  return {
    id: seed.id,
    shortName: seed.shortName,
    name: seed.name,
    color: seed.color,
    type: seed.type,
    path,
    cumulativeM,
    lengthM: cumulativeM[cumulativeM.length - 1] ?? 0,
    stops,
    freeFlowKmh: seed.freeFlowKmh,
  };
}

export function createMockRoutes(): TransitRoute[] {
  return ROUTE_SEEDS.map(buildRoute);
}

function vehicleLabel(route: TransitRoute, id: string): string {
  return `${route.type === 'bus' ? 'Bus' : 'Train'} ${id}`;
}

export function createMockFleet(routes: TransitRoute[], nowMs: number = Date.now()): Vehicle[] {
  const fleet: Vehicle[] = [];
  for (const route of routes) {
    const seed = ROUTE_SEEDS.find((s) => s.id === route.id);
    const count = seed?.vehicles ?? 4;
    const depot = seed?.depot ?? 0;

    for (let i = 0; i < count; i++) {
      const id = `${route.shortName}-${String(i + 1).padStart(2, '0')}`;
      const direction: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const offsetM = (route.lengthM * (i + 0.5)) / count;
      const sample = samplePath(route.path, route.cumulativeM, offsetM);
      const delaySec = Math.round((Math.random() - 0.3) * 240);
      fleet.push({
        id,
        label: vehicleLabel(route, id),
        routeId: route.id,
        type: route.type,
        position: sample.position,
        headingDeg: direction === 1 ? sample.headingDeg : (sample.headingDeg + 180) % 360,
        speedKmh: route.freeFlowKmh * 0.7,
        status: delaySec > DELAYED_ENTER_SEC ? 'delayed' : 'active',
        delaySec,
        nextStopName: findNextStop(route, offsetM, direction)?.stop.name ?? null,
        offsetM,
        direction,
        updatedAt: nowMs,
      });
    }

    for (let d = 0; d < depot; d++) {
      const id = `${route.shortName}-D${d + 1}`;
      const start = samplePath(route.path, route.cumulativeM, 0);
      fleet.push({
        id,
        label: vehicleLabel(route, id),
        routeId: route.id,
        type: route.type,
        position: start.position,
        headingDeg: start.headingDeg,
        speedKmh: 0,
        status: 'depot',
        delaySec: 0,
        nextStopName: route.stops[0]?.name ?? null,
        offsetM: 0,
        direction: 1,
        updatedAt: nowMs,
      });
    }
  }
  return fleet;
}

/**
 * Time-varying traffic factor in [0.3, 1]: 1 = free flow. Two superimposed sine waves give a slow
 * "rush hour" wave plus shorter incidents; the phase is derived from the route id so routes differ.
 */
export function congestionFactor(route: TransitRoute, simTimeSec: number): number {
  const phase = (hashString(route.id) % 628) / 100;
  const slow = 0.25 * Math.sin((2 * Math.PI * simTimeSec) / 1800 + phase);
  const fast = 0.08 * Math.sin((2 * Math.PI * simTimeSec) / 420 + 2 * phase);
  return Math.min(1, Math.max(0.3, 0.7 + slow + fast));
}

export interface NextStop {
  stop: Stop;
  distanceM: number;
}

export function findNextStop(route: TransitRoute, offsetM: number, direction: 1 | -1): NextStop | null {
  if (direction === 1) {
    const stop = route.stops.find((s) => s.offsetM > offsetM);
    return stop ? { stop, distanceM: stop.offsetM - offsetM } : null;
  }
  for (let i = route.stops.length - 1; i >= 0; i--) {
    const stop = route.stops[i];
    if (stop && stop.offsetM < offsetM) return { stop, distanceM: offsetM - stop.offsetM };
  }
  return null;
}

/** Advance every in-service vehicle by `dtSimSec` simulated seconds. Pure: returns a new array. */
export function advanceFleet(
  vehicles: Vehicle[],
  routes: TransitRoute[],
  dtSimSec: number,
  simTimeSec: number,
  nowMs: number,
): Vehicle[] {
  const routeById = new Map(routes.map((r) => [r.id, r]));

  return vehicles.map((v) => {
    if (v.status === 'depot') return v;
    const route = routeById.get(v.routeId);
    if (!route) return v;

    const upcoming = findNextStop(route, v.offsetM, v.direction);
    const stopFactor =
      upcoming && upcoming.distanceM < STOP_SLOWDOWN_RADIUS_M
        ? 0.4 + 0.6 * (upcoming.distanceM / STOP_SLOWDOWN_RADIUS_M)
        : 1;

    const noise = (Math.random() - 0.5) * 3;
    const target = Math.max(0, route.freeFlowKmh * congestionFactor(route, simTimeSec) * stopFactor + noise);
    const speedKmh = v.speedKmh + (target - v.speedKmh) * (1 - Math.exp(-dtSimSec / 12));

    let offsetM = v.offsetM + v.direction * (speedKmh / 3.6) * dtSimSec;
    let direction = v.direction;
    if (offsetM >= route.lengthM) {
      offsetM = route.lengthM - (offsetM - route.lengthM);
      direction = -1;
    } else if (offsetM <= 0) {
      offsetM = -offsetM;
      direction = 1;
    }
    offsetM = Math.min(Math.max(offsetM, 0), route.lengthM);

    const sample = samplePath(route.path, route.cumulativeM, offsetM);
    const delaySec = Math.min(
      900,
      Math.max(-120, v.delaySec + dtSimSec * DELAY_RATE * (1 - speedKmh / (route.freeFlowKmh * 0.75))),
    );
    const status =
      v.status === 'delayed'
        ? delaySec < DELAYED_EXIT_SEC
          ? 'active'
          : 'delayed'
        : delaySec > DELAYED_ENTER_SEC
          ? 'delayed'
          : 'active';

    return {
      ...v,
      position: sample.position,
      headingDeg: direction === 1 ? sample.headingDeg : (sample.headingDeg + 180) % 360,
      speedKmh,
      status,
      delaySec,
      nextStopName: findNextStop(route, offsetM, direction)?.stop.name ?? route.stops.at(-1)?.name ?? null,
      offsetM,
      direction,
      updatedAt: nowMs,
    };
  });
}

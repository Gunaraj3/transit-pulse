/**
 * Live data adapter. Talks to the TransitPulse proxy (server/proxy.mjs):
 *   /api/network      static GTFS -> routes, shapes, stops
 *   /api/rt/vehicles  GTFS-Realtime VehiclePositions (protobuf)
 *   /api/rt/trips     GTFS-Realtime TripUpdates (protobuf), used for schedule delay
 */
import type { Stop, Telemetry, TransitRoute, VehicleType, LngLat } from '../types/transit';
import { env } from '../config/env';
import { cumulativeDistances, haversineM } from '../utils/geo';
import { colorFromString } from '../utils/hash';

export interface FeedConfig {
  liveApi: string | null;
  pollMs: number;
}

export function readFeedConfig(): FeedConfig {
  return { liveApi: env.liveApi, pollMs: env.gtfsRtPollMs };
}

function toNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number') return value;
  if (value && typeof (value as { toNumber?: unknown }).toNumber === 'function') {
    return (value as { toNumber(): number }).toNumber();
  }
  return fallback;
}

async function loadBindings() {
  const mod = await import('gtfs-realtime-bindings');
  // Depending on bundler interop the bindings sit on the namespace or on `.default`.
  return (mod as unknown as { default?: typeof mod }).default ?? mod;
}

async function fetchFeed(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`GTFS-RT request failed with HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();
  const bindings = await loadBindings();
  return bindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));
}

export async function fetchVehiclePositions(apiBase: string, signal?: AbortSignal): Promise<Telemetry[]> {
  const feed = await fetchFeed(`${apiBase}/api/rt/vehicles`, signal);
  const now = Date.now();
  const out: Telemetry[] = [];
  for (const entity of feed.entity) {
    const vp = entity.vehicle;
    const pos = vp?.position;
    if (!vp || !pos) continue;
    out.push({
      vehicleId: vp.vehicle?.id ?? entity.id,
      routeId: vp.trip?.routeId ?? 'unknown',
      tripId: vp.trip?.tripId ?? undefined,
      timestamp: vp.timestamp ? toNumber(vp.timestamp, now / 1000) * 1000 : now,
      position: [pos.longitude, pos.latitude],
      headingDeg: pos.bearing ?? 0,
      speedKmh: (pos.speed ?? 0) * 3.6,
    });
  }
  return out;
}

/** tripId -> delay in seconds (first stop-time update that carries a delay). Optional feed. */
export async function fetchTripDelays(apiBase: string, signal?: AbortSignal): Promise<Map<string, number>> {
  const feed = await fetchFeed(`${apiBase}/api/rt/trips`, signal);
  const out = new Map<string, number>();
  for (const entity of feed.entity) {
    const tu = entity.tripUpdate;
    const tripId = tu?.trip?.tripId;
    if (!tu || !tripId) continue;
    const upd = tu.stopTimeUpdate?.find((u) => u.arrival?.delay != null || u.departure?.delay != null);
    const delay = upd?.arrival?.delay ?? upd?.departure?.delay;
    if (delay != null) out.set(tripId, toNumber(delay, 0));
  }
  return out;
}

interface NetworkRouteDto {
  id: string;
  shortName: string;
  name: string;
  color: string | null;
  type: VehicleType;
  path: LngLat[];
  stops: { id: string; name: string; position: LngLat }[];
}

/** Static network from the proxy, converted to the app's route model (cumulative distances, stop offsets). */
export async function fetchNetwork(apiBase: string, signal?: AbortSignal): Promise<TransitRoute[]> {
  const res = await fetch(`${apiBase}/api/network`, { signal });
  if (!res.ok) throw new Error(`Static network request failed with HTTP ${res.status}`);
  const dtos = (await res.json()) as NetworkRouteDto[];
  return dtos.map((d) => {
    const cumulativeM = cumulativeDistances(d.path);
    const stops: Stop[] = d.stops.map((s) => {
      let bestI = 0;
      let best = Infinity;
      d.path.forEach((p, i) => {
        const dist = haversineM(p, s.position);
        if (dist < best) { best = dist; bestI = i; }
      });
      return { id: s.id, name: s.name, position: s.position, offsetM: cumulativeM[bestI] ?? 0 };
    });
    return {
      id: d.id,
      shortName: d.shortName,
      name: d.name,
      color: d.color ?? colorFromString(d.id),
      type: d.type,
      path: d.path,
      cumulativeM,
      lengthM: cumulativeM[cumulativeM.length - 1] ?? 0,
      stops,
      freeFlowKmh: d.type === 'train' ? 50 : 30,
    };
  });
}

/** Route stub for vehicles whose route is not in the static network. */
export function createPlaceholderRoute(routeId: string): TransitRoute {
  return {
    id: routeId,
    shortName: routeId,
    name: `Route ${routeId}`,
    color: colorFromString(routeId),
    type: 'bus',
    path: [],
    cumulativeM: [],
    lengthM: 0,
    stops: [],
    freeFlowKmh: 40,
  };
}

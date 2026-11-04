/**
 * GTFS-Realtime adapter. Decodes a VehiclePositions protobuf feed into the app's `Telemetry`
 * shape. Static GTFS (shapes/stops) and TripUpdates are not merged, so live routes have no
 * geometry and delay is unknown; the simulator remains the full-featured mode.
 */
import type { Telemetry, TransitRoute } from '../types/transit';
import { env } from '../config/env';
import { colorFromString } from '../utils/hash';

export interface FeedConfig {
  gtfsRtUrl: string | null;
  pollMs: number;
}

export function readFeedConfig(): FeedConfig {
  return { gtfsRtUrl: env.gtfsRtUrl, pollMs: env.gtfsRtPollMs };
}

function toNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number') return value;
  if (value && typeof (value as { toNumber?: unknown }).toNumber === 'function') {
    return (value as { toNumber(): number }).toNumber();
  }
  return fallback;
}

export async function fetchGtfsRtSnapshot(url: string, signal?: AbortSignal): Promise<Telemetry[]> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`GTFS-RT request failed with HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();

  const mod = await import('gtfs-realtime-bindings');
  const bindings = (mod as { default?: typeof mod }).default ?? mod;
  const feed = bindings.transit_realtime.FeedMessage.decode(new Uint8Array(buffer));

  const now = Date.now();
  const out: Telemetry[] = [];
  for (const entity of feed.entity) {
    const vp = entity.vehicle;
    const pos = vp?.position;
    if (!vp || !pos) continue;
    out.push({
      vehicleId: vp.vehicle?.id ?? entity.id,
      routeId: vp.trip?.routeId ?? 'unknown',
      timestamp: vp.timestamp ? toNumber(vp.timestamp, now / 1000) * 1000 : now,
      position: [pos.longitude, pos.latitude],
      headingDeg: pos.bearing ?? 0,
      speedKmh: (pos.speed ?? 0) * 3.6,
    });
  }
  return out;
}

/** Route stub for feeds where only the route id is known. */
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

import type { LngLat } from '../types/transit';

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (deg: number): number => (deg * Math.PI) / 180;
const toDeg = (rad: number): number => (rad * 180) / Math.PI;

/** Great-circle distance in metres. */
export function haversineM(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from a to b in degrees clockwise from north (0–360). */
export function bearingDeg(a: LngLat, b: LngLat): number {
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Cumulative distance (metres) at every vertex; first element is 0. */
export function cumulativeDistances(path: LngLat[]): number[] {
  const out: number[] = [];
  let total = 0;
  path.forEach((point, i) => {
    const prev = path[i - 1];
    if (prev) total += haversineM(prev, point);
    out.push(total);
  });
  return out;
}

export function lerpLngLat(a: LngLat, b: LngLat, t: number): LngLat {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export interface PathSample {
  position: LngLat;
  headingDeg: number;
}

/** Position and heading at `offsetM` metres along a polyline (clamped to its ends). */
export function samplePath(path: LngLat[], cumulativeM: number[], offsetM: number): PathSample {
  const last = path.length - 1;
  const total = cumulativeM[last] ?? 0;
  const d = Math.min(Math.max(offsetM, 0), total);

  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((cumulativeM[mid] ?? 0) <= d) lo = mid;
    else hi = mid;
  }

  const a = path[lo];
  const b = path[Math.min(lo + 1, last)];
  if (!a || !b) return { position: [0, 0], headingDeg: 0 };

  const segStart = cumulativeM[lo] ?? 0;
  const segLen = (cumulativeM[Math.min(lo + 1, last)] ?? 0) - segStart;
  const t = segLen > 0 ? (d - segStart) / segLen : 0;
  return { position: lerpLngLat(a, b, t), headingDeg: bearingDeg(a, b) };
}

/**
 * Catmull–Rom spline through the control points. The curve passes exactly through every
 * control point, at vertex index `i * segmentsPerLeg`, so stop offsets stay exact.
 */
export function smoothPath(points: LngLat[], segmentsPerLeg = 12): LngLat[] {
  if (points.length < 3) return points;
  const out: LngLat[] = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = points[Math.max(i - 1, 0)] as LngLat;
    const p1 = points[i] as LngLat;
    const p2 = points[i + 1] as LngLat;
    const p3 = points[Math.min(i + 2, last)] as LngLat;
    for (let s = 0; s < segmentsPerLeg; s++) {
      const t = s / segmentsPerLeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const axis = (k: 0 | 1): number =>
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([axis(0), axis(1)]);
    }
  }
  out.push(points[last] as LngLat);
  return out;
}

/** Along-path offset (metres) of the vertex nearest to `point`. Good enough for dense shapes. */
export function snapOffsetM(path: LngLat[], cumulativeM: number[], point: LngLat): number {
  let bestI = 0;
  let best = Infinity;
  const cos = Math.cos(toRad(point[1]));
  for (let i = 0; i < path.length; i++) {
    const p = path[i] as LngLat;
    const dx = (p[0] - point[0]) * cos;
    const dy = p[1] - point[1];
    const d = dx * dx + dy * dy;
    if (d < best) { best = d; bestI = i; }
  }
  return cumulativeM[bestI] ?? 0;
}

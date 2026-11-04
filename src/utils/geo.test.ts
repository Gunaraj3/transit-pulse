import { describe, expect, it } from 'vitest';
import type { LngLat } from '../types/transit';
import { bearingDeg, cumulativeDistances, haversineM, samplePath, smoothPath } from './geo';

describe('geo utils', () => {
  it('computes ~111.2 km per degree of latitude', () => {
    expect(haversineM([0, 0], [0, 1])).toBeGreaterThan(111_000);
    expect(haversineM([0, 0], [0, 1])).toBeLessThan(111_400);
  });

  it('computes cardinal bearings', () => {
    expect(bearingDeg([0, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(bearingDeg([0, 0], [1, 0])).toBeCloseTo(90, 5);
  });

  it('samples the midpoint of a straight path', () => {
    const path: LngLat[] = [
      [0, 0],
      [0, 1],
    ];
    const cum = cumulativeDistances(path);
    const mid = samplePath(path, cum, (cum[1] ?? 0) / 2);
    expect(mid.position[1]).toBeCloseTo(0.5, 5);
  });

  it('clamps offsets beyond the path ends', () => {
    const path: LngLat[] = [
      [0, 0],
      [0, 1],
    ];
    const cum = cumulativeDistances(path);
    expect(samplePath(path, cum, -50).position).toEqual([0, 0]);
    expect(samplePath(path, cum, 1e9).position[1]).toBeCloseTo(1, 5);
  });

  it('smoothed path passes through every control point', () => {
    const pts: LngLat[] = [
      [0, 0],
      [1, 0.5],
      [2, 0],
      [3, 1],
    ];
    const smooth = smoothPath(pts, 8);
    pts.forEach((p, i) => {
      const q = smooth[i * 8] as LngLat;
      expect(q[0]).toBeCloseTo(p[0], 9);
      expect(q[1]).toBeCloseTo(p[1], 9);
    });
  });
});

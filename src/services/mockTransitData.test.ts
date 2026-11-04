import { describe, expect, it } from 'vitest';
import { computeMetrics } from '../utils/metrics';
import { advanceFleet, congestionFactor, createMockFleet, createMockRoutes } from './mockTransitData';

describe('mock transit simulation', () => {
  const routes = createMockRoutes();

  it('places stops in increasing order along each route', () => {
    for (const route of routes) {
      const offsets = route.stops.map((s) => s.offsetM);
      expect(offsets[0]).toBe(0);
      expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
      expect(offsets.at(-1)).toBeCloseTo(route.lengthM, 3);
    }
  });

  it('keeps congestion factor within bounds', () => {
    for (const route of routes) {
      for (let t = 0; t < 7200; t += 30) {
        const f = congestionFactor(route, t);
        expect(f).toBeGreaterThanOrEqual(0.3);
        expect(f).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps vehicles on their route and depot vehicles parked over a long run', () => {
    let fleet = createMockFleet(routes, 0);
    const depotIds = fleet.filter((v) => v.status === 'depot').map((v) => v.id);
    expect(depotIds.length).toBeGreaterThan(0);

    for (let i = 1; i <= 2000; i++) {
      fleet = advanceFleet(fleet, routes, 4, i * 4, i * 200);
    }

    for (const v of fleet) {
      const route = routes.find((r) => r.id === v.routeId);
      expect(v.offsetM).toBeGreaterThanOrEqual(0);
      expect(v.offsetM).toBeLessThanOrEqual(route?.lengthM ?? 0);
      expect(v.speedKmh).toBeGreaterThanOrEqual(0);
      if (depotIds.includes(v.id)) {
        expect(v.status).toBe('depot');
        expect(v.speedKmh).toBe(0);
      }
    }
  });

  it('computes fleet metrics', () => {
    const fleet = createMockFleet(routes, 0);
    const m = computeMetrics(fleet, routes);
    expect(m.totalVehicles).toBe(fleet.length);
    expect(m.activeVehicles + m.depotVehicles).toBe(m.totalVehicles);
    expect(m.congestionIndex).toBeGreaterThanOrEqual(0);
    expect(m.congestionIndex).toBeLessThanOrEqual(1);
  });
});

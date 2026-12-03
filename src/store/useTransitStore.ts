import { create } from 'zustand';
import type {
  DataSource,
  FleetMetrics,
  SimulationSpeed,
  SpeedUnit,
  Telemetry,
  TransitRoute,
  Vehicle,
  VehicleFilters,
  VehicleStatus,
} from '../types/transit';
import { advanceFleet, createMockFleet, createMockRoutes, SIM_TIME_SCALE } from '../services/mockTransitData';
import { createPlaceholderRoute } from '../services/transitService';
import { snapOffsetM } from '../utils/geo';
import { computeMetrics, computeRouteCongestion, EMPTY_METRICS } from '../utils/metrics';

interface TransitState {
  routes: TransitRoute[];
  vehicles: Vehicle[];
  metrics: FleetMetrics;
  routeCongestion: Record<string, number>;

  dataSource: DataSource;
  simTimeSec: number;
  isPlaying: boolean;
  speedMultiplier: SimulationSpeed;
  unit: SpeedUnit;

  selectedVehicleId: string | null;
  filters: VehicleFilters;

  initSimulation: () => void;
  tick: (realDtSec: number) => void;
  setNetwork: (routes: TransitRoute[]) => void;
  ingestTelemetry: (batch: Telemetry[], delays?: Map<string, number>) => void;
  selectVehicle: (id: string | null) => void;
  toggleRouteFilter: (routeId: string) => void;
  toggleStatusFilter: (status: VehicleStatus) => void;
  clearFilters: () => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: SimulationSpeed) => void;
  toggleUnit: () => void;
}

const toggle = <T,>(list: T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

const derive = (vehicles: Vehicle[], routes: TransitRoute[]) => ({
  metrics: computeMetrics(vehicles, routes),
  routeCongestion: computeRouteCongestion(vehicles, routes),
});

export const useTransitStore = create<TransitState>()((set, get) => ({
  routes: [],
  vehicles: [],
  metrics: EMPTY_METRICS,
  routeCongestion: {},

  dataSource: 'simulation',
  simTimeSec: 0,
  isPlaying: true,
  speedMultiplier: 1,
  unit: 'kmh',

  selectedVehicleId: null,
  filters: { routeIds: [], statuses: [] },

  initSimulation: () => {
    const routes = createMockRoutes();
    const vehicles = createMockFleet(routes);
    set({ dataSource: 'simulation', routes, vehicles, simTimeSec: 0, ...derive(vehicles, routes) });
  },

  tick: (realDtSec) => {
    const s = get();
    if (!s.isPlaying || s.dataSource !== 'simulation') return;
    const dtSim = Math.min(realDtSec, 0.5) * SIM_TIME_SCALE * s.speedMultiplier;
    const simTimeSec = s.simTimeSec + dtSim;
    const vehicles = advanceFleet(s.vehicles, s.routes, dtSim, simTimeSec, Date.now());
    set({ vehicles, simTimeSec, ...derive(vehicles, s.routes) });
  },

  setNetwork: (routes) => set({ dataSource: 'gtfs-rt', routes, vehicles: [], ...derive([], routes) }),

  ingestTelemetry: (batch, delays) => {
    const s = get();
    const fresh = s.dataSource !== 'gtfs-rt';
    const routes = fresh ? [] : [...s.routes];
    const byId = new Map(routes.map((r) => [r.id, r]));

    const vehicles: Vehicle[] = batch.map((t) => {
      let route = byId.get(t.routeId);
      if (!route) {
        route = createPlaceholderRoute(t.routeId);
        routes.push(route);
        byId.set(route.id, route);
      }
      const hasShape = route.path.length > 1;
      const offsetM = hasShape ? snapOffsetM(route.path, route.cumulativeM, t.position) : 0;
      const next = hasShape ? route.stops.find((st) => st.offsetM > offsetM + 20) : undefined;
      const delaySec = (t.tripId && delays?.get(t.tripId)) || 0;
      return {
        id: t.vehicleId,
        label: `Vehicle ${t.vehicleId}`,
        routeId: t.routeId,
        type: route.type,
        position: t.position,
        headingDeg: t.headingDeg,
        speedKmh: t.speedKmh,
        status: delaySec > 180 ? 'delayed' : 'active',
        delaySec,
        nextStopName: next?.name ?? null,
        offsetM,
        direction: 1,
        updatedAt: t.timestamp,
      };
    });

    set({
      dataSource: 'gtfs-rt',
      routes,
      vehicles,
      selectedVehicleId: vehicles.some((v) => v.id === s.selectedVehicleId) ? s.selectedVehicleId : null,
      ...derive(vehicles, routes),
    });
  },

  selectVehicle: (id) => set({ selectedVehicleId: id }),
  toggleRouteFilter: (routeId) =>
    set((s) => ({ filters: { ...s.filters, routeIds: toggle(s.filters.routeIds, routeId) } })),
  toggleStatusFilter: (status) =>
    set((s) => ({ filters: { ...s.filters, statuses: toggle(s.filters.statuses, status) } })),
  clearFilters: () => set({ filters: { routeIds: [], statuses: [] } }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setSpeed: (speedMultiplier) => set({ speedMultiplier }),
  toggleUnit: () => set((s) => ({ unit: s.unit === 'kmh' ? 'mph' : 'kmh' })),
}));

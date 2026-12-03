/** [longitude, latitude] in WGS84 — the GeoJSON / Mapbox ordering. */
export type LngLat = [longitude: number, latitude: number];

export type VehicleType = 'bus' | 'train';
export type VehicleStatus = 'active' | 'delayed' | 'depot';
export type DataSource = 'simulation' | 'gtfs-rt';
export type SpeedUnit = 'kmh' | 'mph';
export type SimulationSpeed = 1 | 2 | 5;

export interface Stop {
  id: string;
  name: string;
  position: LngLat;
  /** Distance of the stop from the route start, measured along the path (metres). */
  offsetM: number;
}

export interface TransitRoute {
  id: string;
  shortName: string;
  name: string;
  color: string;
  type: VehicleType;
  /** Densified polyline the vehicles travel along. Empty for routes discovered via GTFS-RT. */
  path: LngLat[];
  /** Cumulative along-path distance (metres) for every vertex of `path`. */
  cumulativeM: number[];
  lengthM: number;
  stops: Stop[];
  /** Nominal free-flow commercial speed, used as the congestion baseline. */
  freeFlowKmh: number;
}

/** One raw GPS/telemetry sample, regardless of whether it came from the simulator or a GTFS-RT feed. */
export interface Telemetry {
  vehicleId: string;
  routeId: string;
  /** Epoch milliseconds. */
  timestamp: number;
  position: LngLat;
  headingDeg: number;
  speedKmh: number;
  /** GTFS trip id, used to join TripUpdates delays (live feeds only). */
  tripId?: string;
}

export interface Vehicle {
  id: string;
  label: string;
  routeId: string;
  type: VehicleType;
  position: LngLat;
  headingDeg: number;
  speedKmh: number;
  status: VehicleStatus;
  /** Schedule adherence: positive = late, negative = early (seconds). */
  delaySec: number;
  nextStopName: string | null;
  /** Along-route position in metres (simulation only). */
  offsetM: number;
  direction: 1 | -1;
  updatedAt: number;
}

export interface FleetMetrics {
  totalVehicles: number;
  /** Vehicles in service (active + delayed). */
  activeVehicles: number;
  delayedVehicles: number;
  depotVehicles: number;
  avgSpeedKmh: number;
  /** 0 (free flow) … 1 (standstill), mean speed deficit relative to free-flow speed. */
  congestionIndex: number;
}

/** An empty list means "no restriction" for that dimension. */
export interface VehicleFilters {
  routeIds: string[];
  statuses: VehicleStatus[];
}

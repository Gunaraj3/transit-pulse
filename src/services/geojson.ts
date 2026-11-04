import type { FeatureCollection, LineString, Point } from 'geojson';
import type { TransitRoute } from '../types/transit';

export function routesToGeoJSON(routes: TransitRoute[]): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: routes
      .filter((r) => r.path.length > 1)
      .map((r) => ({
        type: 'Feature' as const,
        properties: { routeId: r.id, color: r.color, name: r.name },
        geometry: { type: 'LineString' as const, coordinates: r.path },
      })),
  };
}

export function stopsToGeoJSON(routes: TransitRoute[]): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: routes.flatMap((r) =>
      r.stops.map((s) => ({
        type: 'Feature' as const,
        properties: { routeId: r.id, color: r.color, name: s.name },
        geometry: { type: 'Point' as const, coordinates: s.position },
      })),
    ),
  };
}

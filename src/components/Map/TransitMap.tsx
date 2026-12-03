import { useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import type { ExpressionSpecification } from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapPinOff } from 'lucide-react';
import { env } from '../../config/env';
import { SIM_TICK_MS } from '../../services/mockTransitData';
import { routesToGeoJSON, stopsToGeoJSON } from '../../services/geojson';
import { readFeedConfig } from '../../services/transitService';
import { useTransitStore } from '../../store/useTransitStore';
import type { DataSource, LngLat, TransitRoute } from '../../types/transit';
import { filterVehicles } from '../../utils/format';
import { lerpLngLat } from '../../utils/geo';
import { createVehicleMarkerView, type VehicleMarkerView } from './VehicleMarker';

const MAP_STYLE = 'mapbox://styles/mapbox/dark-v11';
const INITIAL_CENTER: LngLat = [85.335, 27.7];

/** Keyless raster basemap used when Mapbox refuses the token / style (dev & demo fallback). */
const FALLBACK_STYLE: mapboxgl.StyleSpecification = {
  version: 8,
  sources: {
    basemap: {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors © CARTO',
    },
  },
  layers: [{ id: 'basemap', type: 'raster', source: 'basemap' }],
};

interface MarkerEntry {
  marker: mapboxgl.Marker;
  view: VehicleMarkerView;
  from: LngLat;
  to: LngLat;
  startMs: number;
  durationMs: number;
  settled: boolean;
}

const positionAt = (e: MarkerEntry, now: number): LngLat =>
  lerpLngLat(e.from, e.to, Math.min(1, Math.max(0, (now - e.startMs) / e.durationMs)));

function routesBounds(routes: TransitRoute[]): [LngLat, LngLat] | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const r of routes) {
    const pts = r.path.length > 0 ? r.path : r.stops.map((s) => s.position);
    for (const [lng, lat] of pts) {
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
    }
  }

  return minLng === Infinity ? null : [[minLng, minLat], [maxLng, maxLat]];
}

export function TransitMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef(new Map<string, MarkerEntry>());
  const fittedSourceRef = useRef<DataSource | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const routes = useTransitStore((s) => s.routes);
  const vehicles = useTransitStore((s) => s.vehicles);
  const filters = useTransitStore((s) => s.filters);
  const selectedId = useTransitStore((s) => s.selectedVehicleId);
  const dataSource = useTransitStore((s) => s.dataSource);

  const visible = useMemo(() => filterVehicles(vehicles, filters), [vehicles, filters]);
  const routeById = useMemo(() => new Map(routes.map((r) => [r.id, r])), [routes]);
  const selectedRouteId = useMemo(
    () => vehicles.find((v) => v.id === selectedId)?.routeId ?? null,
    [vehicles, selectedId],
  );

  // --- Map lifecycle -------------------------------------------------------------------------
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !env.mapboxToken) return;

    mapboxgl.accessToken = env.mapboxToken;
    const map = new mapboxgl.Map({
      container,
      style: MAP_STYLE,
      center: INITIAL_CENTER,
      zoom: 11.6,
      attributionControl: true,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'bottom-right');

    let ready = false;
    let usingFallback = false;

    // Overlay layers are (re)added on every style load so they survive a basemap fallback.
    const addOverlay = (): void => {
      if (map.getSource('routes')) return;
      map.addSource('routes', { type: 'geojson', data: routesToGeoJSON([]) });
      map.addSource('stops', { type: 'geojson', data: stopsToGeoJSON([]) });

      map.addLayer({
        id: 'routes-casing',
        type: 'line',
        source: 'routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#020617', 'line-width': 7, 'line-opacity': 0.6 },
      });
      map.addLayer({
        id: 'routes-line',
        type: 'line',
        source: 'routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.9 },
      });
      map.addLayer({
        id: 'stops-circle',
        type: 'circle',
        source: 'stops',
        filter: ['==', ['get', 'routeId'], ''],
        paint: {
          'circle-radius': 5,
          'circle-color': '#ffffff',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 2.5,
        },
      });
      // Text labels need a glyph source, which the keyless fallback style does not provide.
      if (!usingFallback) {
        map.addLayer({
          id: 'stops-label',
          type: 'symbol',
          source: 'stops',
          filter: ['==', ['get', 'routeId'], ''],
          layout: {
            'text-field': ['get', 'name'],
            'text-size': 11,
            'text-offset': [0, 1.1],
            'text-anchor': 'top',
            'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
          },
          paint: { 'text-color': '#e2e8f0', 'text-halo-color': '#0b1220', 'text-halo-width': 1.5 },
        });
      }
      ready = true;
      setMapReady(true);
    };
    map.on('style.load', addOverlay);

    map.on('error', (event) => {
      const message = event.error?.message ?? 'Unknown map error';
      console.error('[TransitPulse] Mapbox error:', event.error);
      if (ready || usingFallback) return; // ignore non-fatal tile/sprite errors after startup
      usingFallback = true;
      setMapError(message);
      map.setStyle(FALLBACK_STYLE);
    });

    map.on('click', () => useTransitStore.getState().selectVehicle(null));

    const markers = markersRef.current;
    return () => {
      markers.forEach((entry) => entry.marker.remove());
      markers.clear();
      map.remove();
      mapRef.current = null;
      fittedSourceRef.current = null;
      setMapReady(false);
    };
  }, []);

  // --- Route + stop geometry ---------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    (map.getSource('routes') as mapboxgl.GeoJSONSource | undefined)?.setData(routesToGeoJSON(routes));
    (map.getSource('stops') as mapboxgl.GeoJSONSource | undefined)?.setData(stopsToGeoJSON(routes));
  }, [mapReady, routes]);

  // --- Fit map to loaded network whenever the data source changes ----------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || fittedSourceRef.current === dataSource) return;
    const bounds = routesBounds(routes);
    if (!bounds) return;
    const isInitial = fittedSourceRef.current === null;
    fittedSourceRef.current = dataSource;
    map.fitBounds(bounds, { padding: 60, maxZoom: 13, duration: isInitial ? 0 : 800 });
  }, [mapReady, dataSource, routes]);

  // --- Route filtering + selection highlight ------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const routeFilter: ExpressionSpecification | null =
      filters.routeIds.length > 0 ? ['in', ['get', 'routeId'], ['literal', filters.routeIds]] : null;
    map.setFilter('routes-line', routeFilter);
    map.setFilter('routes-casing', routeFilter);

    const selected = selectedRouteId ?? '';
    map.setPaintProperty('routes-line', 'line-width', ['case', ['==', ['get', 'routeId'], selected], 6, 3]);
    map.setPaintProperty(
      'routes-line',
      'line-opacity',
      selectedRouteId ? ['case', ['==', ['get', 'routeId'], selected], 1, 0.3] : 0.9,
    );
    const stopFilter: ExpressionSpecification = ['==', ['get', 'routeId'], selected];
    map.setFilter('stops-circle', stopFilter);
    if (map.getLayer('stops-label')) map.setFilter('stops-label', stopFilter);
  }, [mapReady, filters.routeIds, selectedRouteId]);

  // --- Marker sync: create / retarget / remove ----------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const markers = markersRef.current;
    const now = performance.now();
    const durationMs = dataSource === 'simulation' ? SIM_TICK_MS : readFeedConfig().pollMs;
    const seen = new Set<string>();

    for (const v of visible) {
      seen.add(v.id);
      const existing = markers.get(v.id);
      if (existing) {
        existing.from = positionAt(existing, now);
        existing.to = v.position;
        existing.startMs = now;
        existing.durationMs = durationMs;
        existing.settled = false;
        existing.view.update(v, v.id === selectedId);
        continue;
      }
      const color = routeById.get(v.routeId)?.color ?? '#94a3b8';
      const view = createVehicleMarkerView(v, color, (id) => useTransitStore.getState().selectVehicle(id));
      const marker = new mapboxgl.Marker({ element: view.element, anchor: 'center' })
        .setLngLat(v.position)
        .addTo(map);
      view.update(v, v.id === selectedId);
      markers.set(v.id, {
        marker,
        view,
        from: v.position,
        to: v.position,
        startMs: now,
        durationMs,
        settled: true,
      });
    }

    markers.forEach((entry, id) => {
      if (!seen.has(id)) {
        entry.marker.remove();
        markers.delete(id);
      }
    });
  }, [mapReady, visible, selectedId, routeById, dataSource]);

  // --- Smooth interpolation between telemetry samples ---------------------------------------
  useEffect(() => {
    if (!mapReady) return;
    let raf = 0;
    const frame = (): void => {
      const now = performance.now();
      markersRef.current.forEach((entry) => {
        if (entry.settled) return;
        const t = (now - entry.startMs) / entry.durationMs;
        entry.marker.setLngLat(positionAt(entry, now));
        if (t >= 1) entry.settled = true;
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [mapReady]);

  // --- Fly to a newly selected vehicle -------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !selectedId) return;
    const vehicle = useTransitStore.getState().vehicles.find((v) => v.id === selectedId);
    if (!vehicle) return;
    map.easeTo({ center: vehicle.position, zoom: Math.max(map.getZoom(), 13), duration: 700 });
  }, [mapReady, selectedId]);

  if (!env.mapboxToken) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 p-6">
        <div className="max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 text-center shadow-xl">
          <MapPinOff className="mx-auto mb-3 h-8 w-8 text-amber-300" aria-hidden />
          <h2 className="text-lg font-semibold text-white">Mapbox token missing</h2>
          <p className="mt-2 text-sm text-slate-300">
            Copy <code className="rounded bg-slate-800 px-1">.env.example</code> to{' '}
            <code className="rounded bg-slate-800 px-1">.env</code>, set{' '}
            <code className="rounded bg-slate-800 px-1">VITE_MAPBOX_TOKEN</code> to a public Mapbox token and
            restart the dev server.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {mapError && (
        <div
          role="status"
          className="absolute bottom-10 left-1/2 z-10 w-[min(32rem,90%)] -translate-x-1/2 rounded-xl border border-amber-400/40 bg-slate-900/95 p-3 text-xs shadow-xl"
        >
          <p className="font-semibold text-amber-300">Mapbox style unavailable, showing fallback basemap</p>
          <p className="mt-1 break-words text-slate-300">{mapError}</p>
          <p className="mt-1 text-slate-400">
            Usually a 403: check the token&apos;s URL restrictions and scopes (styles:read, fonts:read), then
            restart <code>npm run dev</code>.
          </p>
        </div>
      )}
    </div>
  );
}

# TransitPulse

**A real-time transit fleet monitoring dashboard** built with React, TypeScript, Mapbox GL JS and Tailwind CSS.
It streams (simulated or live GTFS-Realtime) vehicle telemetry onto an interactive map and derives fleet-level
performance metrics such as average speed and a congestion index.

> Built as a portfolio project for Intelligent Transportation Systems (ITS): telemetry ingestion, vehicle-state
> modelling, schedule-adherence tracking and traffic-performance metrics, in a clean, typed front-end architecture.

<!-- Add a screenshot or GIF here: docs/screenshot.png -->

## Features

- **Interactive map**: full-screen Mapbox map with custom SVG markers (bus / train), a heading wedge showing direction
  of travel, and a pulsing red ring for delayed vehicles.
- **Live movement**: telemetry updates 5 times per second; marker positions are interpolated every animation frame,
  so motion looks smooth instead of jumping.
- **Vehicle details**: click a vehicle (on the map or in the list) to see ID, speed, route, next stop, schedule
  adherence (on time / minutes late), heading, route progress and coordinates. The selected route's line and stops
  are highlighted on the map.
- **Filters**: by route and by status (Active, Delayed, In Depot), with live counts and per-route congestion.
- **Metrics bar**: active vehicles, average fleet speed (click to switch km/h and mph), congestion index, delayed count.
- **Controls**: play/pause and a 1x / 2x / 5x simulation-speed slider.
- **Real or simulated data**: polls a GTFS-Realtime feed if configured, otherwise runs a built-in simulator.
  Falls back to the simulator automatically if the feed fails repeatedly.
- **Resilient basemap**: if Mapbox rejects the token or style, the app switches to a free keyless basemap and shows
  a notice instead of a blank screen.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | React 18 + Vite + TypeScript (strict) |
| Map | Mapbox GL JS |
| Styling / icons | Tailwind CSS, Lucide React |
| State | Zustand |
| Live data | GTFS-Realtime (`gtfs-realtime-bindings`) |
| Tests | Vitest |

## How it works

```
 GTFS-RT feed (optional)            Simulator
 services/transitService.ts         services/mockTransitData.ts
          │  Telemetry[]                  │  Vehicle[] every 200 ms
          └──────────────┬────────────────┘
                         ▼
              hooks/useTransitFeed.ts        (heartbeat, polling, fallback)
                         ▼
              store/useTransitStore.ts       (Zustand: vehicles, routes, filters,
                         │                    selection, play/pause, speed, metrics)
        ┌────────────────┼──────────────────────┐
        ▼                ▼                      ▼
   MetricsBar        Sidebar               TransitMap
                (details, filters, list)   (Mapbox + markers + animation)
```

1. **Data in**: the simulator or the GTFS-RT adapter produces vehicle state.
2. **Single store**: everything lands in one Zustand store. Metrics are computed once per update there, so UI
   components only read values.
3. **UI out**: React components render the metrics bar and sidebar. The map manages its markers imperatively
   (create, move, remove) so React does not re-render 25 markers many times per second.

### The simulator

- Routes are defined by a few stops and smoothed into a dense polyline with a Catmull–Rom spline, which passes
  exactly through each stop so stop positions along the route stay accurate.
- Each vehicle stores its distance along its route. Every tick its speed eases toward a target:
  `target = freeFlowSpeed × congestionFactor(t) × stopSlowdown + noise`.
- `congestionFactor(t)` is a slow "rush hour" sine wave plus a faster incident wave, with a different phase per route.
- Vehicles reverse at the terminals, slow near stops, accumulate delay when moving slower than 75% of free flow,
  and use hysteresis (enter delayed at 3 min, leave at 1.5 min) so the status does not flicker.
- Depot vehicles stay parked and are excluded from speed and congestion metrics.

### Congestion index

For in-service vehicles *i* on routes with free-flow speed *v_ff*:

```
CI = clamp( mean( 1 − v_i / v_ff(route_i) ), 0, 1 )
```

0 means free flow, 1 means standstill. The UI labels it Free-flowing (< 25), Moderate (< 45) or Heavy.

### GTFS-Realtime mode

Set `VITE_GTFS_RT_URL` to a VehiclePositions protobuf endpoint. The app decodes it into the same `Telemetry` shape the
simulator uses. Limitations: static GTFS (route shapes, stops) and TripUpdates are not merged, so live vehicles have
no route line, next stop or delay status.

## Project structure

```
src/
├── App.tsx, main.tsx, index.css
├── config/env.ts                 typed environment access
├── types/transit.ts              Vehicle, TransitRoute, Telemetry, FleetMetrics, …
├── services/
│   ├── mockTransitData.ts        route/fleet generator and movement model
│   ├── transitService.ts         GTFS-RT adapter
│   └── geojson.ts                routes and stops → GeoJSON
├── store/useTransitStore.ts      Zustand store and actions
├── hooks/useTransitFeed.ts       simulation heartbeat, polling, fallback
├── utils/                        geo math, metrics, formatting, hashing (+ tests)
└── components/
    ├── Map/        TransitMap.tsx, VehicleMarker.ts
    ├── Sidebar/    Sidebar, VehicleDetails, FilterPanel, VehicleList
    ├── Metrics/    MetricsBar.tsx
    └── Controls/   SimulationControls.tsx
```

## Getting started

Requirements: Node.js 18+ and a free Mapbox account.

```bash
git clone <your-repo-url>
cd transit-pulse
npm install
cp .env.example .env      # then edit .env
npm run dev               # http://localhost:5173
```

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_MAPBOX_TOKEN` | yes | Mapbox **public** access token (starts with `pk.`). |
| `VITE_GTFS_RT_URL` | no | GTFS-RT VehiclePositions endpoint. Must allow CORS or be served via your own proxy. |
| `VITE_GTFS_RT_POLL_MS` | no | Polling interval in ms (default `15000`). |

### Getting a Mapbox token

1. Sign up at [mapbox.com](https://www.mapbox.com) and open
   [account.mapbox.com/access-tokens](https://account.mapbox.com/access-tokens/).
2. Copy the **Default public token** (or create one and keep the public scopes, including `styles:read` and `fonts:read`).
3. Put it in `.env` as `VITE_MAPBOX_TOKEN=pk....` and restart the dev server.

Only use public (`pk.`) tokens. `VITE_` variables are bundled into the browser build. Never commit `.env`
(it is already in `.gitignore`).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | TypeScript check only |
| `npm test` | Run unit tests |

## Troubleshooting

- **Amber "Mapbox style unavailable" notice**: Mapbox returned an error (usually HTTP 403). Check the token's URL
  restrictions (add `http://localhost:5173` or clear them) and scopes, then restart `npm run dev`. The app keeps
  working on a fallback basemap meanwhile.
- **"Mapbox token missing" card**: `.env` is missing, misnamed (`.env.txt`), or the dev server was not restarted.
- **No vehicles**: open the browser console for errors; confirm the map notice is not showing a fatal error.

## Roadmap

- Merge static GTFS (`shapes.txt`, `stops.txt`) and TripUpdates for real route geometry and delays
- Headway regularity and bus-bunching metrics
- Historical replay and travel-time prediction
- WebSocket transport for low-latency feeds

## Notes

Route and stop coordinates are approximate and illustrative, and all simulated vehicle data is synthetic.

## Author

Gunaraj Khatri

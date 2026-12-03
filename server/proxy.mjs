// TransitPulse live-data proxy. No dependencies. Run: node server/proxy.mjs
//   GET /api/health
//   GET /api/network          -> routes + shapes + stops (built from the static GTFS zip, cached)
//   GET /api/rt/vehicles      -> raw GTFS-RT VehiclePositions protobuf (CORS enabled)
//   GET /api/rt/trips         -> raw GTFS-RT TripUpdates protobuf
// Choose a feed with FEED=mbta (default) or FEED=austin, or override the URLs via env vars.
import http from 'node:http';
import { buildNetwork } from './gtfsStatic.mjs';

const PRESETS = {
  mbta: {
    staticUrl: 'https://cdn.mbta.com/MBTA_GTFS.zip',
    vehicles: 'https://cdn.mbta.com/realtime/VehiclePositions.pb',
    trips: 'https://cdn.mbta.com/realtime/TripUpdates.pb',
  },
  austin: {
    staticUrl: 'https://www.capmetro.org/gtfs/google_transit.zip',
    vehicles: 'https://data.texas.gov/download/cuc7-ywmd/application%2Foctet-stream',
    trips: 'https://data.texas.gov/download/rmk2-acnw/application%2Foctet-stream',
  },
};
const preset = PRESETS[process.env.FEED ?? 'mbta'] ?? PRESETS.mbta;
const cfg = {
  staticUrl: process.env.GTFS_STATIC_URL ?? preset.staticUrl,
  vehicles: process.env.GTFS_RT_VEHICLES_URL ?? preset.vehicles,
  trips: process.env.GTFS_RT_TRIPS_URL ?? preset.trips,
  port: Number(process.env.PORT ?? 8787),
  apiKey: process.env.GTFS_API_KEY ?? '', // sent as header only if set; never exposed to the browser
  apiKeyHeader: process.env.GTFS_API_KEY_HEADER ?? 'x-api-key',
  origin: process.env.ALLOW_ORIGIN ?? '*',
};

const upstream = (url) =>
  fetch(url, { headers: cfg.apiKey ? { [cfg.apiKeyHeader]: cfg.apiKey } : {}, redirect: 'follow' });

let network = null;
let networkAt = 0;
let networkBuilding = null;
async function getNetwork() {
  if (network && Date.now() - networkAt < 6 * 3600_000) return network;
  if (!networkBuilding) {
    networkBuilding = (async () => {
      const res = await upstream(cfg.staticUrl);
      if (!res.ok) throw new Error(`static GTFS HTTP ${res.status}`);
      const built = buildNetwork(Buffer.from(await res.arrayBuffer()));
      network = built; networkAt = Date.now();
      console.log(`[network] ${built.length} routes built`);
      return built;
    })().finally(() => { networkBuilding = null; });
  }
  return networkBuilding;
}

const rtCache = new Map(); // url -> {at, buf}
async function relay(url, res) {
  const hit = rtCache.get(url);
  let buf;
  if (hit && Date.now() - hit.at < 5000) buf = hit.buf; // cap upstream load at 1 request / 5 s
  else {
    const r = await upstream(url);
    if (!r.ok) throw new Error(`upstream HTTP ${r.status}`);
    buf = Buffer.from(await r.arrayBuffer());
    rtCache.set(url, { at: Date.now(), buf });
  }
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(buf);
}

http.createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', cfg.origin);
  const path = new URL(req.url, 'http://x').pathname;
  try {
    if (path === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, feed: process.env.FEED ?? 'mbta' }));
    }
    if (path === '/api/network') {
      const data = await getNetwork();
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(data));
    }
    if (path === '/api/rt/vehicles') return await relay(cfg.vehicles, res);
    if (path === '/api/rt/trips') return await relay(cfg.trips, res);
    res.writeHead(404); res.end('not found');
  } catch (e) {
    console.error('[error]', path, e.message);
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(String(e.message));
  }
}).listen(cfg.port, () => console.log(`TransitPulse proxy on http://localhost:${cfg.port} (${process.env.FEED ?? 'mbta'})`));

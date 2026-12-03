# Live data proxy
    node server/proxy.mjs                 # MBTA (Boston) feed, default
    FEED=austin node server/proxy.mjs     # Capital Metro (Austin)
Then in `.env`:  VITE_LIVE_API=http://localhost:8787   and restart `npm run dev`.
Override URLs with GTFS_STATIC_URL, GTFS_RT_VEHICLES_URL, GTFS_RT_TRIPS_URL; keys via GTFS_API_KEY (server-side only).
Check: http://localhost:8787/api/health, /api/network (JSON), /api/rt/vehicles (binary).

export const env = {
  mapboxToken: import.meta.env.VITE_MAPBOX_TOKEN?.trim() ?? '',
  /** Base URL of the live-data proxy (e.g. http://localhost:8787). Unset = simulation only. */
  liveApi: (import.meta.env.VITE_LIVE_API?.trim() || '').replace(/\/$/, '') || null,
  gtfsRtPollMs: Number(import.meta.env.VITE_GTFS_RT_POLL_MS) || 15_000,
} as const;

export const env = {
  mapboxToken: import.meta.env.VITE_MAPBOX_TOKEN?.trim() ?? '',
  gtfsRtUrl: import.meta.env.VITE_GTFS_RT_URL?.trim() || null,
  gtfsRtPollMs: Number(import.meta.env.VITE_GTFS_RT_POLL_MS) || 15_000,
} as const;

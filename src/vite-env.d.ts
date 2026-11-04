/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MAPBOX_TOKEN?: string;
  readonly VITE_GTFS_RT_URL?: string;
  readonly VITE_GTFS_RT_POLL_MS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

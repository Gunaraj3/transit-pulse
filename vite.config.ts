import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  build: {
    // mapbox-gl is large by nature; split it so the app shell stays small.
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: { mapbox: ['mapbox-gl'] },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

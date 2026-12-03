import { useEffect } from 'react';
import { SIM_TICK_MS } from '../services/mockTransitData';
import { fetchNetwork, fetchTripDelays, fetchVehiclePositions, readFeedConfig } from '../services/transitService';
import { useTransitStore } from '../store/useTransitStore';

const MAX_FAILURES_BEFORE_FALLBACK = 3;

/**
 * Drives the store. With VITE_LIVE_API set it loads the static network once, then polls GTFS-Realtime
 * (vehicles + trip delays). If live data cannot be loaded it falls back to the simulator.
 */
export function useTransitFeed(): void {
  useEffect(() => {
    const store = useTransitStore.getState();
    store.initSimulation();

    let last = performance.now();
    const simTimer = window.setInterval(() => {
      const now = performance.now();
      useTransitStore.getState().tick((now - last) / 1000);
      last = now;
    }, SIM_TICK_MS);

    const { liveApi, pollMs } = readFeedConfig();
    const controller = new AbortController();
    let pollTimer: number | undefined;
    let failures = 0;
    let stopped = false;

    const poll = async (): Promise<void> => {
      if (stopped) return;
      if (useTransitStore.getState().isPlaying && liveApi) {
        try {
          const [vehicles, delays] = await Promise.all([
            fetchVehiclePositions(liveApi, controller.signal),
            fetchTripDelays(liveApi, controller.signal).catch(() => undefined),
          ]);
          useTransitStore.getState().ingestTelemetry(vehicles, delays);
          failures = 0;
        } catch (err) {
          if (controller.signal.aborted) return;
          failures += 1;
          console.warn('[TransitPulse] live poll failed', err);
          if (failures >= MAX_FAILURES_BEFORE_FALLBACK && useTransitStore.getState().dataSource === 'gtfs-rt') {
            useTransitStore.getState().initSimulation();
            stopped = true; // live feed is down: stay on the simulator
            return;
          }
        }
      }
      if (!stopped) pollTimer = window.setTimeout(() => void poll(), pollMs);
    };

    if (liveApi) {
      void (async () => {
        try {
          const routes = await fetchNetwork(liveApi, controller.signal);
          if (stopped) return;
          useTransitStore.getState().setNetwork(routes);
        } catch (err) {
          if (controller.signal.aborted) return;
          console.warn('[TransitPulse] static network unavailable, staying on simulation', err);
          return;
        }
        void poll();
      })();
    }

    return () => {
      stopped = true;
      controller.abort();
      window.clearInterval(simTimer);
      if (pollTimer) window.clearTimeout(pollTimer);
    };
  }, []);
}

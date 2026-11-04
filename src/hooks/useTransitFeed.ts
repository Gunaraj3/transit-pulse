import { useEffect } from 'react';
import { SIM_TICK_MS } from '../services/mockTransitData';
import { fetchGtfsRtSnapshot, readFeedConfig } from '../services/transitService';
import { useTransitStore } from '../store/useTransitStore';

const MAX_FAILURES_BEFORE_FALLBACK = 3;

/**
 * Owns all data ingestion:
 *  - a fixed-rate simulation heartbeat (no-op unless in simulation mode and playing)
 *  - optional GTFS-RT polling that swaps in live data and falls back to the simulator on failure
 */
export function useTransitFeed(): void {
  useEffect(() => {
    useTransitStore.getState().initSimulation();
  }, []);

  useEffect(() => {
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      useTransitStore.getState().tick(dt);
    }, SIM_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const { gtfsRtUrl, pollMs } = readFeedConfig();
    if (!gtfsRtUrl) return;

    const controller = new AbortController();
    let failures = 0;

    const poll = async (): Promise<void> => {
      const store = useTransitStore.getState();
      if (!store.isPlaying && store.dataSource === 'gtfs-rt') return;
      try {
        const batch = await fetchGtfsRtSnapshot(gtfsRtUrl, controller.signal);
        failures = 0;
        useTransitStore.getState().ingestTelemetry(batch);
      } catch (error) {
        if (controller.signal.aborted) return;
        failures += 1;
        console.warn('[TransitPulse] GTFS-RT poll failed:', error);
        const current = useTransitStore.getState();
        if (current.dataSource === 'gtfs-rt' && failures >= MAX_FAILURES_BEFORE_FALLBACK) {
          current.initSimulation();
        }
      }
    };

    void poll();
    const id = window.setInterval(() => void poll(), pollMs);
    return () => {
      controller.abort();
      window.clearInterval(id);
    };
  }, []);
}

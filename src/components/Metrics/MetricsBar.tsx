import { Activity, Gauge, Radio, TrafficCone, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTransitStore } from '../../store/useTransitStore';
import { congestionTone, speedUnitLabel, speedValue } from '../../utils/format';

function Metric({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-[8.5rem] flex-1 items-center gap-3 rounded-xl bg-white/5 px-3 py-2">
      <span className="text-sky-300">{icon}</span>
      <div>
        <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
        <div className="text-lg font-semibold leading-tight tabular-nums text-white">{children}</div>
      </div>
    </div>
  );
}

export function MetricsBar() {
  const metrics = useTransitStore((s) => s.metrics);
  const unit = useTransitStore((s) => s.unit);
  const toggleUnit = useTransitStore((s) => s.toggleUnit);
  const dataSource = useTransitStore((s) => s.dataSource);
  const tone = congestionTone(metrics.congestionIndex);

  return (
    <header className="z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 bg-slate-900 px-3 py-2">
      <div className="mr-2 flex items-center gap-2">
        <h1 className="text-base font-bold tracking-tight text-white">TransitPulse</h1>
        <span
          className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
            dataSource === 'gtfs-rt' ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-400/15 text-amber-300'
          }`}
        >
          <Radio className="h-3 w-3" aria-hidden />
          {dataSource === 'gtfs-rt' ? 'GTFS-RT live' : 'Simulation'}
        </span>
      </div>

      <Metric icon={<Activity className="h-5 w-5" />} label="Active vehicles">
        {metrics.activeVehicles}
        <span className="text-xs font-normal text-slate-400"> / {metrics.totalVehicles}</span>
      </Metric>

      <button
        type="button"
        onClick={toggleUnit}
        className="flex min-w-[8.5rem] flex-1 text-left"
        aria-label={`Average fleet speed in ${speedUnitLabel(unit)}. Click to switch units.`}
        title="Click to switch km/h / mph"
      >
        <Metric icon={<Gauge className="h-5 w-5" />} label="Avg speed">
          {speedValue(metrics.avgSpeedKmh, unit)}
          <span className="text-xs font-normal text-slate-400"> {speedUnitLabel(unit)}</span>
        </Metric>
      </button>

      <Metric icon={<TrafficCone className="h-5 w-5" />} label="Congestion index">
        <span className={tone.text}>{Math.round(metrics.congestionIndex * 100)}</span>
        <span className={`ml-1 text-xs font-normal ${tone.text}`}>{tone.label}</span>
        <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-slate-700">
          <div
            className={`h-full rounded-full ${tone.bar} transition-all`}
            style={{ width: `${Math.round(metrics.congestionIndex * 100)}%` }}
          />
        </div>
      </Metric>

      <Metric icon={<TriangleAlert className="h-5 w-5" />} label="Delayed">
        {metrics.delayedVehicles}
      </Metric>
    </header>
  );
}

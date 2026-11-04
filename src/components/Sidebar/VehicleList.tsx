import { useMemo } from 'react';
import { useTransitStore } from '../../store/useTransitStore';
import { filterVehicles, formatSpeed, STATUS_META } from '../../utils/format';

export function VehicleList() {
  const vehicles = useTransitStore((s) => s.vehicles);
  const routes = useTransitStore((s) => s.routes);
  const filters = useTransitStore((s) => s.filters);
  const selectedId = useTransitStore((s) => s.selectedVehicleId);
  const unit = useTransitStore((s) => s.unit);
  const select = useTransitStore((s) => s.selectVehicle);

  const visible = useMemo(() => filterVehicles(vehicles, filters), [vehicles, filters]);
  const colors = useMemo(() => new Map(routes.map((r) => [r.id, r.color])), [routes]);

  if (visible.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-400">No vehicles match the current filters.</p>;
  }

  return (
    <ul className="space-y-1" aria-label="Vehicles">
      {visible.map((v) => (
        <li key={v.id}>
          <button
            type="button"
            onClick={() => select(v.id)}
            aria-current={v.id === selectedId}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
              v.id === selectedId ? 'bg-sky-400/15 ring-1 ring-sky-400/40' : 'hover:bg-white/5'
            }`}
          >
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: colors.get(v.routeId) ?? '#94a3b8' }}
              aria-hidden
            />
            <span className="flex-1 font-medium text-slate-100">{v.id}</span>
            <span className="text-xs tabular-nums text-slate-400">{formatSpeed(v.speedKmh, unit)}</span>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${STATUS_META[v.status].dot}`}
              title={STATUS_META[v.status].label}
              aria-label={STATUS_META[v.status].label}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

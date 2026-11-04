import { useMemo } from 'react';
import { useTransitStore } from '../../store/useTransitStore';
import type { VehicleStatus } from '../../types/transit';
import { congestionTone, STATUS_META } from '../../utils/format';

const STATUSES: VehicleStatus[] = ['active', 'delayed', 'depot'];

const chip = (active: boolean): string =>
  `flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition ${
    active
      ? 'border-sky-400/60 bg-sky-400/15 text-sky-100'
      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
  }`;

export function FilterPanel() {
  const routes = useTransitStore((s) => s.routes);
  const vehicles = useTransitStore((s) => s.vehicles);
  const filters = useTransitStore((s) => s.filters);
  const congestion = useTransitStore((s) => s.routeCongestion);
  const toggleRoute = useTransitStore((s) => s.toggleRouteFilter);
  const toggleStatus = useTransitStore((s) => s.toggleStatusFilter);
  const clear = useTransitStore((s) => s.clearFilters);

  const statusCounts = useMemo(() => {
    const counts: Record<VehicleStatus, number> = { active: 0, delayed: 0, depot: 0 };
    vehicles.forEach((v) => (counts[v.status] += 1));
    return counts;
  }, [vehicles]);

  const hasFilters = filters.routeIds.length > 0 || filters.statuses.length > 0;

  return (
    <section aria-label="Filters" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Filters</h3>
        {hasFilters && (
          <button type="button" onClick={clear} className="text-xs text-sky-300 hover:underline">
            Clear all
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by route">
        {routes.map((route) => {
          const index = congestion[route.id];
          const tone = index === undefined ? null : congestionTone(index);
          return (
            <button
              key={route.id}
              type="button"
              aria-pressed={filters.routeIds.includes(route.id)}
              onClick={() => toggleRoute(route.id)}
              className={chip(filters.routeIds.includes(route.id))}
              title={route.name}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: route.color }} aria-hidden />
              {route.shortName}
              {tone && index !== undefined && (
                <span className={`text-[10px] ${tone.text}`}>{Math.round(index * 100)}%</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={filters.statuses.includes(status)}
            onClick={() => toggleStatus(status)}
            className={chip(filters.statuses.includes(status))}
          >
            <span className={`h-2 w-2 rounded-full ${STATUS_META[status].dot}`} aria-hidden />
            {STATUS_META[status].label}
            <span className="text-[10px] text-slate-400">{statusCounts[status]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

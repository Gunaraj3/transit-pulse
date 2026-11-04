import { PanelLeftClose } from 'lucide-react';
import { useTransitStore } from '../../store/useTransitStore';
import { FilterPanel } from './FilterPanel';
import { VehicleDetails } from './VehicleDetails';
import { VehicleList } from './VehicleList';

interface SidebarProps {
  onCollapse: () => void;
}

export function Sidebar({ onCollapse }: SidebarProps) {
  const selectedId = useTransitStore((s) => s.selectedVehicleId);
  const vehicle = useTransitStore((s) => s.vehicles.find((v) => v.id === selectedId) ?? null);
  const route = useTransitStore((s) => s.routes.find((r) => r.id === vehicle?.routeId));
  const unit = useTransitStore((s) => s.unit);
  const select = useTransitStore((s) => s.selectVehicle);

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/85 shadow-2xl backdrop-blur">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <h2 className="text-sm font-semibold text-white">Fleet</h2>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Collapse sidebar"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {vehicle && <VehicleDetails vehicle={vehicle} route={route} unit={unit} onClose={() => select(null)} />}
        <FilterPanel />
        <VehicleList />
      </div>
    </aside>
  );
}

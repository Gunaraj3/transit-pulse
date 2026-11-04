import { Bus, Clock, Gauge, MapPin, Navigation, Route as RouteIcon, TrainFront, X } from 'lucide-react';
import type { SpeedUnit, TransitRoute, Vehicle } from '../../types/transit';
import { formatClock, formatDelay, formatSpeed, STATUS_META } from '../../utils/format';

interface VehicleDetailsProps {
  vehicle: Vehicle;
  route: TransitRoute | undefined;
  unit: SpeedUnit;
  onClose: () => void;
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate-400">
        {icon}
        {label}
      </dt>
      <dd className="text-right text-sm font-medium text-slate-100">{children}</dd>
    </div>
  );
}

export function VehicleDetails({ vehicle, route, unit, onClose }: VehicleDetailsProps) {
  const status = STATUS_META[vehicle.status];
  const TypeIcon = vehicle.type === 'train' ? TrainFront : Bus;
  const progress = route && route.lengthM > 0 ? Math.round((vehicle.offsetM / route.lengthM) * 100) : null;
  const color = route?.color ?? '#94a3b8';
  const [lng, lat] = vehicle.position;

  return (
    <section
      aria-label={`Details for ${vehicle.label}`}
      className="rounded-xl border border-white/10 bg-slate-800/70 p-4"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow"
            style={{ backgroundColor: color }}
          >
            <TypeIcon className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-semibold text-white">{vehicle.id}</h2>
            <p className="flex items-center gap-1.5 text-xs">
              <span className={`h-2 w-2 rounded-full ${status.dot}`} aria-hidden />
              <span className={status.text}>{status.label}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close vehicle details"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <dl className="mt-3 divide-y divide-white/5">
        <Row icon={<RouteIcon className="h-3.5 w-3.5" aria-hidden />} label="Route">
          {route ? `${route.shortName} · ${route.name}` : vehicle.routeId}
        </Row>
        <Row icon={<Gauge className="h-3.5 w-3.5" aria-hidden />} label="Speed">
          {formatSpeed(vehicle.speedKmh, unit)}
        </Row>
        <Row icon={<MapPin className="h-3.5 w-3.5" aria-hidden />} label="Next stop">
          {vehicle.nextStopName ?? '—'}
        </Row>
        <Row icon={<Clock className="h-3.5 w-3.5" aria-hidden />} label="Schedule">
          <span className={vehicle.delaySec > 180 ? 'text-red-300' : 'text-emerald-300'}>
            {vehicle.status === 'depot' ? 'Not in service' : formatDelay(vehicle.delaySec)}
          </span>
        </Row>
        <Row icon={<Navigation className="h-3.5 w-3.5" aria-hidden />} label="Heading">
          {Math.round(vehicle.headingDeg)}°
        </Row>
      </dl>

      {progress !== null && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>Route progress</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-700">
            <div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: color }} />
          </div>
        </div>
      )}

      <p className="mt-3 text-[11px] text-slate-500">
        {lat.toFixed(5)}, {lng.toFixed(5)} · updated {formatClock(vehicle.updatedAt)}
      </p>
    </section>
  );
}

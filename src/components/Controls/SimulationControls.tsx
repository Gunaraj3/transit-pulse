import { Pause, Play } from 'lucide-react';
import { useTransitStore } from '../../store/useTransitStore';
import type { SimulationSpeed } from '../../types/transit';

const SPEEDS: SimulationSpeed[] = [1, 2, 5];

export function SimulationControls() {
  const isPlaying = useTransitStore((s) => s.isPlaying);
  const speed = useTransitStore((s) => s.speedMultiplier);
  const dataSource = useTransitStore((s) => s.dataSource);
  const setPlaying = useTransitStore((s) => s.setPlaying);
  const setSpeed = useTransitStore((s) => s.setSpeed);

  const speedLocked = dataSource !== 'simulation';

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/85 px-3 py-2 shadow-xl backdrop-blur">
      <button
        type="button"
        onClick={() => setPlaying(!isPlaying)}
        aria-label={isPlaying ? 'Pause live updates' : 'Resume live updates'}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-white transition hover:bg-sky-400"
      >
        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-px" />}
      </button>

      <div className={speedLocked ? 'opacity-50' : undefined}>
        <input
          type="range"
          min={0}
          max={SPEEDS.length - 1}
          step={1}
          value={Math.max(0, SPEEDS.indexOf(speed))}
          disabled={speedLocked}
          onChange={(e) => setSpeed(SPEEDS[Number(e.target.value)] ?? 1)}
          aria-label="Simulation speed"
          aria-valuetext={`${speed}x`}
          title={speedLocked ? 'Speed control applies to the simulator only' : 'Simulation speed'}
          className="block w-28 accent-sky-400"
        />
        <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
          {SPEEDS.map((s) => (
            <span key={s} className={s === speed ? 'font-semibold text-sky-300' : undefined}>
              {s}x
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

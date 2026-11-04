import { useState } from 'react';
import { PanelLeftOpen } from 'lucide-react';
import { SimulationControls } from './components/Controls/SimulationControls';
import { TransitMap } from './components/Map/TransitMap';
import { MetricsBar } from './components/Metrics/MetricsBar';
import { Sidebar } from './components/Sidebar/Sidebar';
import { useTransitFeed } from './hooks/useTransitFeed';

export default function App() {
  useTransitFeed();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-full flex-col bg-slate-950">
      <MetricsBar />

      <main className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0">
          <TransitMap />
        </div>

        {sidebarOpen ? (
          <div className="absolute inset-x-3 bottom-10 z-10 max-h-[50%] md:inset-x-auto md:left-3 md:top-3 md:max-h-none md:w-[22rem]">
            <Sidebar onCollapse={() => setSidebarOpen(false)} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
            className="absolute left-3 top-3 z-10 rounded-xl border border-white/10 bg-slate-900/85 p-2 text-slate-200 shadow-xl backdrop-blur transition hover:bg-slate-800"
          >
            <PanelLeftOpen className="h-5 w-5" />
          </button>
        )}

        <div className="absolute right-3 top-3 z-10">
          <SimulationControls />
        </div>
      </main>
    </div>
  );
}

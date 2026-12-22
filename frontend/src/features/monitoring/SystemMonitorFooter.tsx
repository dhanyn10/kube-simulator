import { Radio } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface SystemMonitorFooterProps {
  isDark: boolean;
  isSimulating: boolean;
  isPaused: boolean;
  simulationSpeed: number;
}

export const SystemMonitorFooter = ({
  isDark,
  isSimulating,
  isPaused,
  simulationSpeed,
}: SystemMonitorFooterProps) => (
  <footer
    className={classNames(
      'h-9 px-3 sm:px-5 flex items-center justify-between gap-3 border-t text-[10px] font-mono select-none',
      isDark ? 'bg-[#181b1f] border-[#22252b] text-slate-400' : 'bg-white border-slate-200 text-slate-500'
    )}
  >
    <div className="flex items-center gap-3 sm:gap-6 min-w-0">
      <span className={classNames("flex items-center gap-1.5 font-bold truncate", isDark ? "text-blue-400" : "text-blue-600")}>
        <Radio size={12} className={isSimulating && !isPaused ? 'animate-pulse shrink-0' : 'shrink-0'} />
        System Monitor Engine (Go Broker Synced)
      </span>
      <span className="hidden sm:inline">Speed: {simulationSpeed}x</span>
      <span className="hidden sm:inline">IPC: Wails v3 + BroadcastChannel</span>
    </div>
    <div className="hidden md:block shrink-0">
      <span>Multi-Window System Monitor</span>
    </div>
  </footer>
);

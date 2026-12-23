import React from 'react';
import { Activity, Edit2, Lock } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { formatMinuteToHHMM } from './kubechart';

interface InteractiveTrafficChartHeaderProps {
  readonly name: string;
  readonly colorMode: string;
  readonly isDark: boolean;
  readonly values: number[];
  readonly actualTraffic?: number;
  readonly isSimulating?: boolean;
  readonly isPaused?: boolean;
  readonly isApplied?: boolean;
  readonly editingLocked?: boolean;
  readonly currentMinuteIndex?: number;
  readonly onUpdateName: (newName: string) => void;
}

const READOUT_STATUS_CLASSES = {
  paused: {
    dark: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    light: 'border-amber-300 bg-amber-50 text-amber-700',
  },
  live: {
    dark: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    light: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  },
} as const;

const resolveReadoutStatusClass = (isDark: boolean, isPaused: boolean, isSimulating: boolean): string => {
  const status = isPaused && !isSimulating ? 'paused' : 'live';
  return READOUT_STATUS_CLASSES[status][isDark ? 'dark' : 'light'];
};

const SimulationReadout = ({
  isDark,
  isSimulating,
  isPaused,
  actualTraffic,
  currentMinuteIndex,
}: {
  readonly isDark: boolean;
  readonly isSimulating: boolean;
  readonly isPaused: boolean;
  readonly actualTraffic?: number;
  readonly currentMinuteIndex: number;
}) => {
  const hasActual = typeof actualTraffic === 'number' && Number.isFinite(actualTraffic);
  const statusLabel = isPaused && !isSimulating ? 'Paused' : 'Live';
  const statusClass = resolveReadoutStatusClass(isDark, isPaused, isSimulating);

  return (
    <span
      data-testid="chart-simulation-readout"
      className={classNames(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold',
        statusClass
      )}
    >
      <span>{statusLabel}</span>
      <span>{formatMinuteToHHMM(currentMinuteIndex)}</span>
      {hasActual && (
        <span data-testid="chart-actual-traffic">
          · Actual: {Math.round(actualTraffic).toLocaleString()} req/min
        </span>
      )}
    </span>
  );
};

export const InteractiveTrafficChartHeader: React.FC<InteractiveTrafficChartHeaderProps> = ({
  name,
  colorMode,
  isDark,
  values,
  actualTraffic,
  isSimulating = false,
  isPaused = false,
  isApplied = false,
  editingLocked = false,
  currentMinuteIndex = 0,
  onUpdateName,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-3 mb-3 px-1">
    <div className="flex items-center gap-2 flex-1 min-w-[240px]">
      <Activity size={18} className="text-blue-500 shrink-0" />
      <div className="flex items-center gap-1.5 flex-1">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 shrink-0">
          Profile:
        </span>
        <div className="relative flex-1 max-w-sm flex items-center">
          <input
            type="text"
            value={name}
            disabled={editingLocked}
            title={editingLocked ? 'Pause or stop the simulation to rename this profile' : undefined}
            onChange={(e) => onUpdateName(e.target.value)}
            className={classNames(
              "w-full px-2.5 py-1 rounded-lg border text-xs font-bold text-blue-400 outline-none transition-all focus:ring-2 focus:ring-blue-500/50",
              editingLocked ? "opacity-60 cursor-not-allowed pr-7" : "",
              colorMode === 'dark' ? "bg-slate-900 border-slate-700" : "bg-white border-slate-300"
            )}
          />
          {editingLocked ? (
            <Lock size={13} className="absolute right-2.5 text-amber-400 pointer-events-none" />
          ) : (
            <Edit2 size={13} className="absolute right-2.5 text-slate-400 pointer-events-none" />
          )}
        </div>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-3 text-xs font-mono font-semibold">
      {isApplied && (isSimulating || isPaused) && (
        <SimulationReadout
          isDark={isDark}
          isSimulating={isSimulating}
          isPaused={isPaused}
          actualTraffic={actualTraffic}
          currentMinuteIndex={currentMinuteIndex}
        />
      )}
      <span className={classNames(isDark ? "text-slate-400" : "text-slate-500")}>
        Min: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{Math.min(...values).toLocaleString()}</strong>
      </span>
      <span className={classNames(isDark ? "text-slate-400" : "text-slate-500")}>
        Peak: <strong className="text-blue-500">{Math.max(...values).toLocaleString()}</strong> req/min
      </span>
    </div>
  </div>
);

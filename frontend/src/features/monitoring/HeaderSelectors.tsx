import { Clock } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { SimulationSpeed, TimeRangeFilter } from './types';
import {
  SPEED_OPTIONS,
  TIME_RANGE_OPTIONS,
  getSpeedButtonClass,
  getTimeRangeButtonClass,
} from './headerHelpers';

export const SpeedSelector = ({
  simulationSpeed,
  sendControl,
  isDark = true,
}: {
  readonly simulationSpeed: SimulationSpeed;
  readonly sendControl: (action: string, options?: any) => void;
  readonly isDark?: boolean;
}) => (
  <div className={classNames(
    "flex items-center rounded border p-0.5 text-[10px] font-mono font-bold",
    isDark ? "border-slate-700/60 bg-slate-900/60" : "border-slate-200 bg-slate-100"
  )}>
    {SPEED_OPTIONS.map((s) => (
      <button
        key={`speed-${s}`}
        type="button"
        onClick={() => sendControl('speed', { speed: s })}
        className={classNames(
          'px-2 py-0.5 rounded transition-all',
          getSpeedButtonClass(simulationSpeed === s, isDark)
        )}
      >
        {s}x
      </button>
    ))}
  </div>
);

export const TimeRangeSelector = ({
  timeRange,
  setTimeRange,
  isDark,
}: {
  readonly timeRange: TimeRangeFilter;
  readonly setTimeRange: (t: TimeRangeFilter) => void;
  readonly isDark: boolean;
}) => (
  <div className={classNames(
    "flex flex-wrap items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded border text-[10px] font-mono",
    isDark ? "border-slate-700/60 bg-slate-900/40 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
  )}>
    <Clock size={12} className={classNames("shrink-0", isDark ? "text-slate-400" : "text-slate-500")} />
    <span className={classNames("hidden lg:inline font-sans text-[10px] mr-0.5", isDark ? "text-slate-400" : "text-slate-500")}>Interval:</span>
    {TIME_RANGE_OPTIONS.map((range) => (
      <button
        key={`range-${range}`}
        type="button"
        onClick={() => setTimeRange(range)}
        className={classNames(
          'px-1.5 py-0.5 rounded transition-colors cursor-pointer',
          getTimeRangeButtonClass(timeRange === range, isDark)
        )}
      >
        {range}
      </button>
    ))}
  </div>
);

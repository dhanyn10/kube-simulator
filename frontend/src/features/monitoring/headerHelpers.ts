import { SimulationSpeed, TimeRangeFilter } from './types';

export const TICK_INTERVAL_MAP: Record<SimulationSpeed, string> = {
  10: '15ms',
  5: '30ms',
  1: '150ms',
};

export const SPEED_OPTIONS: SimulationSpeed[] = [1, 5, 10];
export const TIME_RANGE_OPTIONS: TimeRangeFilter[] = ['1h', '30m', '15m', '10m', '5m', '1m'];

export const getSimulationStatusInfo = (isSimulating: boolean, isPaused: boolean, isDark: boolean = true) => {
  // A paused simulation is reported by the main window as isSimulating=false + isPaused=true.
  if (isPaused) {
    return {
      label: 'Paused',
      badgeClass: isDark
        ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
        : 'bg-amber-50 text-amber-800 border-amber-300',
      dotClass: isDark ? 'bg-amber-400' : 'bg-amber-500',
    };
  }
  if (!isSimulating) {
    return {
      label: 'Idle',
      badgeClass: isDark
        ? 'bg-slate-800/60 text-slate-400 border-slate-700/50'
        : 'bg-slate-100 text-slate-600 border-slate-200',
      dotClass: isDark ? 'bg-slate-500' : 'bg-slate-400',
    };
  }
  return {
    label: 'Live',
    badgeClass: isDark
      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
      : 'bg-emerald-50 text-emerald-800 border-emerald-300',
    dotClass: isDark ? 'bg-emerald-400 animate-ping' : 'bg-emerald-500 animate-ping',
  };
};

export const getPrimaryButtonClass = (canStart: boolean, isDark: boolean): string => {
  if (canStart) {
    return isDark
      ? "text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
      : "text-emerald-700 hover:bg-emerald-100 cursor-pointer";
  }
  return isDark
    ? "text-slate-500 opacity-40 cursor-not-allowed"
    : "text-slate-400 opacity-40 cursor-not-allowed";
};

export const getPlaybackGroupClass = (isPaused: boolean, isDark: boolean): string => {
  if (isPaused) {
    return isDark ? "border-amber-500/40 bg-amber-500/5" : "border-amber-300 bg-amber-50";
  }
  return isDark ? "border-slate-700/60 bg-slate-900/60" : "border-slate-200 bg-slate-100";
};

export const getSpeedButtonClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) return 'bg-blue-600 text-white shadow-sm';
  return isDark
    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200';
};

export const getTimeRangeButtonClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) return 'bg-blue-600 text-white font-bold';
  return isDark
    ? 'text-slate-400 hover:text-slate-200'
    : 'text-slate-600 hover:text-slate-900';
};

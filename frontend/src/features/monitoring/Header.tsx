import { memo } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { WindowControls } from '@/features/ui/WindowControls';
import { TimeRangeFilter, SimulationSpeed, SystemMonitorColorMode } from './types';
import { TICK_INTERVAL_MAP } from './headerHelpers';
import { ClusterLogo, SystemMonitorLiveStatus } from './HeaderStatus';
import { SimulationPlaybackControls } from './SimulationPlaybackControls';
import { SpeedSelector, TimeRangeSelector } from './HeaderSelectors';

interface SystemMonitorHeaderProps {
  readonly isSimulating: boolean;
  readonly isPaused: boolean;
  readonly simulationSpeed: SimulationSpeed;
  readonly timeRange: TimeRangeFilter;
  readonly setTimeRange: (t: TimeRangeFilter) => void;
  readonly sendControl: (action: string, options?: any) => void;
  readonly colorMode: SystemMonitorColorMode;
  readonly simulatedTime?: string;
  readonly canStart?: boolean;
  readonly onClose?: () => void;
  readonly onMaximize?: () => void;
}

export const SystemMonitorHeader = memo(({
  isSimulating,
  isPaused,
  simulationSpeed,
  timeRange,
  setTimeRange,
  sendControl,
  colorMode,
  simulatedTime = '00:00',
  canStart = true,
  onClose,
  onMaximize,
}: SystemMonitorHeaderProps) => {
  const isDark = colorMode === 'dark';
  const tickInterval = TICK_INTERVAL_MAP[simulationSpeed] || '150ms';

  return (
    <header className="flex flex-col shrink-0 select-none">
      {/* 1. Native Frameless Titlebar (Identical to main app MenuBar) */}
      <div
        data-testid="system-monitor-header"
        onDoubleClick={onMaximize}
        className={classNames(
          'wails-drag h-10 border-b flex items-center justify-between pl-3 pr-0 z-50 text-xs transition-colors gap-2',
          isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
        )}
      >
        <div className="wails-no-drag flex items-center gap-2 min-w-0 truncate">
          <ClusterLogo />
          <span className="hidden sm:inline font-bold text-[11px] tracking-wide whitespace-nowrap">Kube Simulator</span>
          <span className="hidden sm:inline text-slate-500 text-[11px]">/</span>
          <span className={classNames("font-semibold text-[11px] font-mono truncate", isDark ? "text-blue-400" : "text-blue-600")}>System Monitor</span>
          <span className={classNames("hidden md:inline-block text-[9px] px-1.5 py-0.5 rounded font-mono border shrink-0", isDark ? "bg-slate-800 text-slate-400 border-slate-700" : "bg-slate-200 text-slate-600 border-slate-300")}>Cluster</span>
        </div>

        {/* Center Draggable Spacer */}
        <div className="flex-1 h-full min-w-[16px]" />

        {/* Right: Window Controls */}
        <div className="shrink-0">
          <WindowControls
            colorMode={colorMode}
            onClose={onClose}
          />
        </div>
      </div>

      {/* 2. Simulation & System Monitor Action Ribbon */}
      <div
        className={classNames(
          'wails-drag min-h-11 py-1.5 px-3 sm:px-4 border-b flex flex-wrap items-center justify-between gap-2 z-40 transition-colors',
          isDark ? 'bg-[#181b1f] border-[#22252b] text-slate-200' : 'bg-white border-slate-200 text-slate-800'
        )}
      >
        {/* Left: Live Status & Simulation Controls */}
        <div className="wails-no-drag flex flex-wrap items-center gap-1.5 sm:gap-2.5">
          <SystemMonitorLiveStatus isSimulating={isSimulating} isPaused={isPaused} isDark={isDark} />

          {/* Simulated 24-Hour Timeline Clock */}
          <div className={classNames(
            "hidden sm:flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono whitespace-nowrap",
            isDark ? "border-slate-700/60 bg-slate-900/60 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
          )}>
            <Clock size={11} className={classNames("shrink-0", isDark ? "text-blue-400" : "text-blue-600")} />
            <span>
              <span className="hidden lg:inline">Time: </span>
              <strong className={classNames("font-bold", isDark ? "text-white" : "text-slate-900")}>{simulatedTime}</strong>
              <span className={classNames("hidden md:inline text-[9px]", isDark ? "text-slate-500" : "text-slate-400")}> / 24h</span>
            </span>
          </div>

          <SimulationPlaybackControls
            isSimulating={isSimulating}
            isPaused={isPaused}
            simulationSpeed={simulationSpeed}
            sendControl={sendControl}
            canStart={canStart}
            isDark={isDark}
          />
          <SpeedSelector simulationSpeed={simulationSpeed} sendControl={sendControl} isDark={isDark} />
        </div>

        {/* Center Draggable Spacer for Action Ribbon */}
        <div className="hidden xl:block flex-1 h-full" />

        {/* Right: Time Range & Refresh Clock */}
        <div className="wails-no-drag flex flex-wrap items-center gap-1.5 sm:gap-2 ml-auto">
          <TimeRangeSelector timeRange={timeRange} setTimeRange={setTimeRange} isDark={isDark} />

          {/* Sync Rate Indicator */}
          <div className={classNames(
            "flex items-center gap-1 text-[10px] font-mono px-2 py-1 rounded border whitespace-nowrap shrink-0",
            isDark ? "bg-slate-900/40 border-slate-800 text-slate-400" : "bg-slate-100 border-slate-200 text-slate-600"
          )}>
            <RefreshCw size={11} className={classNames('text-blue-400', isSimulating && !isPaused && 'animate-spin')} />
            <span>{tickInterval}</span>
          </div>
        </div>
      </div>
    </header>
  );
});

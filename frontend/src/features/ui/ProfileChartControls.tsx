import React from 'react';
import { AlertTriangle, Clock, ZoomIn } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { PROFILE_INTERVAL_OPTIONS } from './kubechart';

export interface ResampleWarningOverlayProps {
  readonly pendingInterval: number | null;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export const ResampleWarningOverlay: React.FC<ResampleWarningOverlayProps> = ({
  pendingInterval,
  onCancel,
  onConfirm,
}) => {
  if (pendingInterval === null) return null;

  const intervalLabel = pendingInterval < 60 ? `${pendingInterval}-minute` : 'hourly';

  return (
    <div
      data-testid="interval-resample-warning-overlay"
      className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200 rounded-xl"
    >
      <div className="flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 mb-3 border border-amber-500/30">
        <AlertTriangle size={24} />
      </div>
      <h4 className="text-sm font-bold text-slate-100 mb-1">
        Simplify Data Warning
      </h4>
      <p className="text-xs text-slate-300 max-w-md mb-5 leading-relaxed">
        Changing the interval will simplify your data to {intervalLabel} reference points. Continue?
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid="cancel-resample-btn"
          onClick={onCancel}
          className="px-4 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          data-testid="confirm-resample-btn"
          onClick={onConfirm}
          className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-xs font-bold text-slate-950 shadow-md transition-colors cursor-pointer"
        >
          Continue
        </button>
      </div>
    </div>
  );
};

export interface ChartControlsBarProps {
  readonly intervalMinutes: number;
  readonly onIntervalChange: (newInterval: number) => void;
  readonly zoomScale: number;
  readonly onZoomChange: (newZoom: number) => void;
  readonly isDark: boolean;
  readonly colorMode: string;
  readonly editingLocked?: boolean;
}

export const ChartControlsBar: React.FC<ChartControlsBarProps> = ({
  intervalMinutes,
  onIntervalChange,
  zoomScale,
  onZoomChange,
  isDark,
  colorMode,
  editingLocked = false,
}) => (
  <div className={classNames(
    "flex flex-wrap items-center justify-between gap-4 mb-3 px-2 py-1.5 rounded-lg border text-xs",
    isDark ? "bg-slate-900/40 border-slate-800" : "bg-slate-50 border-slate-200"
  )}>
    <div className="flex items-center gap-2">
      <Clock size={14} className="text-blue-500" />
      <span className={classNames("font-semibold", isDark ? "text-slate-300" : "text-slate-700")}>Interval:</span>
      <select
        value={intervalMinutes}
        onChange={(e) => onIntervalChange(Number(e.target.value))}
        disabled={editingLocked}
        title={editingLocked ? 'Pause or stop the simulation to change the interval' : undefined}
        className={classNames(
          "px-2 py-1 rounded border text-xs font-bold outline-none transition-all",
          editingLocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
          colorMode === 'dark' ? "bg-slate-900 border-slate-700 text-blue-400" : "bg-white border-slate-300 text-blue-600"
        )}
      >
        {PROFILE_INTERVAL_OPTIONS.map((opt) => (
          <option key={opt.minutes} value={opt.minutes}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>

    <div className="flex items-center gap-2 flex-1 max-w-xs justify-end">
      <ZoomIn size={14} className="text-blue-500 shrink-0" />
      <span className={classNames("font-semibold text-[11px] shrink-0", isDark ? "text-slate-300" : "text-slate-700")}>Horizontal Zoom:</span>
      <input
        type="range"
        min={100}
        max={800}
        step={10}
        value={zoomScale}
        onChange={(e) => onZoomChange(Number(e.target.value))}
        className={classNames("w-28 accent-blue-500 cursor-pointer h-1.5 rounded-lg", isDark ? "bg-slate-700" : "bg-slate-200")}
      />
      <span className={classNames("font-mono text-[10px] w-10 text-right shrink-0", isDark ? "text-slate-400" : "text-slate-500")}>{zoomScale}%</span>
    </div>
  </div>
);

const EDITING_HINT_TONES = {
  locked: { dark: 'text-amber-300', light: 'text-amber-700' },
  idle: { dark: 'text-slate-400', light: 'text-slate-600' },
} as const;

const getEditingHintToneClass = (isEditingLocked: boolean, isDark: boolean): string => {
  const mode = isEditingLocked ? 'locked' : 'idle';
  return EDITING_HINT_TONES[mode][isDark ? 'dark' : 'light'];
};

interface ChartEditingHintProps {
  readonly isEditingLocked: boolean;
  readonly isDark: boolean;
}

/** Helper hint under the chart controls: edit instructions or active-simulation lock notice. */
export const ChartEditingHint: React.FC<ChartEditingHintProps> = ({ isEditingLocked, isDark }) => (
  <p
    data-testid={isEditingLocked ? 'chart-edit-lock-notice' : 'chart-edit-hint'}
    className={classNames(
      "text-[11px] font-medium mb-2 px-1",
      getEditingHintToneClass(isEditingLocked, isDark)
    )}
  >
    {isEditingLocked
      ? 'Simulation is running. Pause or stop it to edit profile points, interval, or name.'
      : 'Drag data points vertically up/down on the Y-axis to dynamically modify traffic values.'}
  </p>
);

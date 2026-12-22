import { Play, Pause, Square } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { SimulationSpeed } from './types';
import {
  getPlaybackGroupClass,
  getPrimaryButtonClass,
} from './headerHelpers';

const PlaybackStartResumeButton = ({
  action,
  label,
  canStart,
  isDark,
  onClick,
}: {
  readonly action: 'start' | 'resume';
  readonly label: string;
  readonly canStart: boolean;
  readonly isDark: boolean;
  readonly onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={!canStart}
    className={classNames(
      "px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-medium rounded transition-colors",
      getPrimaryButtonClass(canStart, isDark)
    )}
    title={canStart ? `${label} Simulation` : `Add an Internet card to ${action} simulation`}
  >
    <Play size={12} fill="currentColor" />
    <span>{label}</span>
  </button>
);

interface SimulationPlaybackControlsProps {
  readonly isSimulating: boolean;
  readonly isPaused: boolean;
  readonly simulationSpeed: SimulationSpeed;
  readonly sendControl: (action: string, options?: any) => void;
  readonly canStart?: boolean;
  readonly isDark?: boolean;
}

export const SimulationPlaybackControls = ({
  isSimulating,
  isPaused,
  simulationSpeed,
  sendControl,
  canStart = true,
  isDark = true,
}: SimulationPlaybackControlsProps) => {
  const renderPrimaryButton = () => {
    if (isPaused) {
      return (
        <PlaybackStartResumeButton
          action="resume"
          label="Resume"
          canStart={canStart}
          isDark={isDark}
          onClick={() => {
            if (!canStart) return;
            sendControl('resume');
          }}
        />
      );
    }
    if (!isSimulating) {
      return (
        <PlaybackStartResumeButton
          action="start"
          label="Start"
          canStart={canStart}
          isDark={isDark}
          onClick={() => {
            if (!canStart) return;
            sendControl('start', { speed: simulationSpeed });
          }}
        />
      );
    }
    return (
      <button
        type="button"
        onClick={() => sendControl('pause')}
        className={classNames(
          "px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-medium rounded transition-colors",
          isDark ? "text-amber-400 hover:bg-amber-500/20" : "text-amber-800 hover:bg-amber-100"
        )}
        title="Pause Simulation"
      >
        <Pause size={12} fill="currentColor" />
        <span>Pause</span>
      </button>
    );
  };

  const playbackGroupClass = getPlaybackGroupClass(isPaused, isDark);

  return (
    <div
      data-testid="system-monitor-simulation-controls"
      className={classNames("flex items-center rounded border p-0.5", playbackGroupClass)}
    >
      {renderPrimaryButton()}
      {(isSimulating || isPaused) && (
        <button
          type="button"
          onClick={() => sendControl('stop')}
          className={classNames(
            "px-2 py-1 rounded transition-colors",
            isDark ? "text-slate-400 hover:text-rose-400 hover:bg-rose-500/20" : "text-slate-500 hover:text-rose-700 hover:bg-rose-100"
          )}
          title="Stop Simulation"
        >
          <Square size={12} fill="currentColor" />
        </button>
      )}
    </div>
  );
};

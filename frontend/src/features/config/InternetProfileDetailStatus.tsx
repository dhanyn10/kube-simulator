import { classNames } from '@/lib/utils';
import { formatMinuteToHHMM } from '@/features/ui/kubechart';

type DetailSimulationStatusKind = 'not-applied' | 'paused' | 'live' | 'idle';

const IDLE_STATUS_TONE = 'border-slate-700/60 bg-slate-800/60 text-slate-400';
const PAUSED_STATUS_TONE = 'border-amber-500/40 bg-amber-500/10 text-amber-300';
const LIVE_STATUS_TONE = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';

export interface DetailSimulationStatusProps {
  readonly isApplied: boolean;
  readonly isSimulating: boolean;
  readonly isPaused: boolean;
  readonly currentMinuteIndex?: number;
  readonly currentTraffic?: number;
}

const resolveDetailStatus = ({
  isApplied,
  isSimulating,
  isPaused,
  currentMinuteIndex,
}: DetailSimulationStatusProps): {
  status: DetailSimulationStatusKind;
  label: string;
  tone: string;
} => {
  if (!isApplied) {
    return { status: 'not-applied', label: 'Not applied to simulation', tone: IDLE_STATUS_TONE };
  }
  if (isPaused && !isSimulating) {
    return {
      status: 'paused',
      label: `Simulation paused · ${formatMinuteToHHMM(currentMinuteIndex ?? 0)}`,
      tone: PAUSED_STATUS_TONE,
    };
  }
  if (isSimulating) {
    return {
      status: 'live',
      label: `Simulation live · ${formatMinuteToHHMM(currentMinuteIndex ?? 0)}`,
      tone: LIVE_STATUS_TONE,
    };
  }
  return { status: 'idle', label: 'Simulation idle', tone: IDLE_STATUS_TONE };
};

export const DetailSimulationStatus = ({
  isApplied,
  isSimulating,
  isPaused,
  currentMinuteIndex,
  currentTraffic,
}: DetailSimulationStatusProps) => {
  const { status, label, tone } = resolveDetailStatus({
    isApplied,
    isSimulating,
    isPaused,
    currentMinuteIndex,
    currentTraffic,
  });
  const hasActual = isApplied && (isSimulating || isPaused) &&
    typeof currentTraffic === 'number' && Number.isFinite(currentTraffic);

  return (
    <span
      data-testid="detail-simulation-status"
      data-status={status}
      className={classNames(
        'inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-mono font-bold',
        tone
      )}
    >
      <span>{label}</span>
      {hasActual && (
        <span data-testid="detail-actual-traffic">
          · Actual: {Math.round(currentTraffic).toLocaleString()} req/min
        </span>
      )}
    </span>
  );
};

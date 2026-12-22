import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface ScaleSliderProps {
  readonly isDark: boolean;
  readonly workerCount: number;
  readonly onChange: (count: number) => void;
}

export const WorkerScaleSlider: React.FC<ScaleSliderProps> = ({ isDark, workerCount, onChange }) => {
  const adjust = (diff: number) => {
    onChange(Math.max(1, Math.min(100, workerCount + diff)));
  };

  return (
    <div className={classNames("p-4 rounded-xl border space-y-3", isDark ? "bg-slate-900/40 border-slate-800" : "bg-white border-slate-200")}>
      <div className="flex items-center justify-between">
        <div>
          <span className={classNames("text-xs font-bold", isDark ? "text-slate-200" : "text-slate-800")}>
            Total Worker Nodes:
          </span>{' '}
          <span className="ml-2 font-mono text-sm font-extrabold text-sky-400" data-testid="worker-count-display">
            {workerCount} {workerCount === 1 ? 'Node' : 'Nodes'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => adjust(-10)}
            disabled={workerCount <= 1}
            className={classNames("budget-chip disabled:opacity-30", isDark ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-700")}
          >
            -10
          </button>
          <button
            type="button"
            onClick={() => adjust(-1)}
            disabled={workerCount <= 1}
            className={classNames("budget-chip disabled:opacity-30", isDark ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-700")}
          >
            -1
          </button>
          <button
            type="button"
            onClick={() => adjust(1)}
            disabled={workerCount >= 100}
            className={classNames("budget-chip disabled:opacity-30", isDark ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-700")}
          >
            +1
          </button>
          <button
            type="button"
            onClick={() => adjust(10)}
            disabled={workerCount >= 100}
            className={classNames("budget-chip disabled:opacity-30", isDark ? "bg-slate-800 border-slate-700 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-700")}
          >
            +10
          </button>
        </div>
      </div>

      <input
        type="range"
        min={1}
        max={100}
        value={workerCount}
        onChange={(e) => onChange(Number.parseInt(e.target.value, 10))}
        data-testid="worker-count-range-slider"
        className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
      />

      <div className="flex justify-between text-[10px] font-mono text-slate-500">
        <span>1 Node (Minikube)</span>
        <span>10 Nodes</span>
        <span>50 Nodes</span>
        <span>100 Nodes (Enterprise)</span>
      </div>
    </div>
  );
};

interface CapacityCardsProps {
  readonly isDark: boolean;
  readonly totalCpu: number;
  readonly totalMem: number;
  readonly maxPods: number;
  readonly cpuPercent: number;
  readonly memPercent: number;
  readonly isOverloaded: boolean;
  readonly isPodCapacityExceeded?: boolean;
  readonly capacitySubtitle?: string;
}

export const WorkerCapacityCards: React.FC<CapacityCardsProps> = ({
  isDark,
  totalCpu,
  totalMem,
  maxPods,
  cpuPercent,
  memPercent,
  isOverloaded,
  isPodCapacityExceeded = false,
  capacitySubtitle = '110 pods/node limit',
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
    <div className={classNames("p-3 rounded-xl border", isDark ? "bg-slate-900/60 border-slate-800" : "bg-slate-50 border-slate-200")}>
      <div className="text-eyebrow-sm">Total Cluster CPU</div>
      <div className={classNames("text-lg font-mono font-extrabold mt-0.5", isOverloaded ? "text-rose-400" : "text-sky-400")}>
        {totalCpu} vCPUs
      </div>
      <div className="text-[10px] text-slate-500 mt-1">{cpuPercent}% of host CPU</div>
    </div>

    <div className={classNames("p-3 rounded-xl border", isDark ? "bg-slate-900/60 border-slate-800" : "bg-slate-50 border-slate-200")}>
      <div className="text-eyebrow-sm">Total Cluster Memory</div>
      <div className={classNames("text-lg font-mono font-extrabold mt-0.5", isOverloaded ? "text-rose-400" : "text-purple-400")}>
        {totalMem} GB RAM
      </div>
      <div className="text-[10px] text-slate-500 mt-1">{memPercent}% of host RAM</div>
    </div>

    <div className={classNames("p-3 rounded-xl border", isDark ? "bg-slate-900/60 border-slate-800" : "bg-slate-50 border-slate-200")}>
      <div className="flex items-center justify-between">
        <div className="text-eyebrow-sm">Max Pods Capacity</div>
        {isPodCapacityExceeded ? (
          <span
            data-testid="pod-capacity-warning-badge"
            className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30"
          >
            Exceeds Limits
          </span>
        ) : (
          <span
            data-testid="pod-capacity-normal-badge"
            className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
          >
            Normal
          </span>
        )}
      </div>
      <div className={classNames("text-lg font-mono font-extrabold mt-0.5", isPodCapacityExceeded ? "text-amber-400" : "text-emerald-400")}>
        {maxPods} Pods
      </div>
      <div data-testid="pod-capacity-subtitle" className="text-[10px] text-slate-500 mt-1 truncate" title={capacitySubtitle}>
        {capacitySubtitle}
      </div>
    </div>
  </div>
);

interface NoticeBannerProps {
  readonly isOverloaded: boolean;
  readonly isWorkloadDeficit: boolean;
  readonly totalCpu: number;
  readonly totalMem: number;
  readonly hostCpu: number;
  readonly hostMem: number;
}

export const WorkerBudgetNoticeBanner: React.FC<NoticeBannerProps> = ({
  isOverloaded,
  isWorkloadDeficit,
  totalCpu,
  totalMem,
  hostCpu,
  hostMem,
}) => {
  if (isOverloaded) {
    return (
      <div className="p-3 rounded-xl border bg-rose-500/10 border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
        <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Local Hardware Budget Exceeded:</span>{' '}
          Cluster demands ({totalCpu} vCPUs / {totalMem} GB RAM) exceed your local machine specs ({hostCpu} vCPUs / {hostMem} GB RAM). This setup works visually in the simulator, but would throttle or fail on a physical local KinD/Minikube environment.
        </div>
      </div>
    );
  }

  if (isWorkloadDeficit) {
    return (
      <div className="p-3 rounded-xl border bg-amber-500/10 border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
        <Info size={16} className="text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Workload Capacity Warning:</span>{' '}
          The allocated worker capacity is less than the active resource requests from Pods on the canvas. Some pods will fail scheduling or stay in Pending state.
        </div>
      </div>
    );
  }

  return null;
};

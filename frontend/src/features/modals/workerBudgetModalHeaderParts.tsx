import React from 'react';
import { Cpu, Server, X, Zap } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  WORKER_PRESETS,
  WorkerNodePreset,
  getBudgetStatusBadgeClass,
} from '@/features/monitoring/workerBudgetHelpers';

interface WorkerBudgetHeaderProps {
  readonly isDark: boolean;
  readonly onClose: () => void;
}

export const WorkerBudgetHeader: React.FC<WorkerBudgetHeaderProps> = ({ isDark, onClose }) => (
  <div className={classNames("flex items-center justify-between p-4 border-b", isDark ? "border-slate-800" : "border-slate-200")}>
    <div className="flex items-center gap-3">
      <div className={classNames("p-2 rounded-xl", isDark ? "bg-sky-500/10 text-sky-400" : "bg-sky-50 text-sky-600")}>
        <Server size={20} />
      </div>
      <div>
        <h2 className={classNames("text-base font-bold", isDark ? "text-slate-100" : "text-slate-900")}>
          Cluster Worker Nodes & Hardware Budget
        </h2>
        <p className={classNames("text-xs", isDark ? "text-slate-400" : "text-slate-500")}>
          Simulate node scaling, evaluate hardware capacity, and preview workload feasibility.
        </p>
      </div>
    </div>
    <button
      type="button"
      data-testid="worker-budget-modal-close"
      onClick={onClose}
      className={classNames("p-1.5 rounded-lg transition-colors", isDark ? "hover:bg-slate-800 text-slate-400 hover:text-slate-200" : "hover:bg-slate-100 text-slate-500 hover:text-slate-700")}
    >
      <X size={18} />
    </button>
  </div>
);

interface WorkerBudgetStatsBannerProps {
  readonly isDark: boolean;
  readonly localCores: number;
  readonly localMem: number;
  readonly demandCpu: number;
  readonly demandMem: number;
  readonly statusLevel: 'safe' | 'warning' | 'danger';
}

export const WorkerBudgetStatsBanner: React.FC<WorkerBudgetStatsBannerProps> = ({
  isDark,
  localCores,
  localMem,
  demandCpu,
  demandMem,
  statusLevel,
}) => (
  <div className={classNames("grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border", isDark ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200")}>
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
        <Cpu size={12} className="text-sky-400" />
        Local PC Hardware
      </div>
      <div className={classNames("text-sm font-mono font-bold mt-0.5", isDark ? "text-slate-200" : "text-slate-800")}>
        {localCores} vCPUs / {localMem} GB RAM
      </div>
      <div className="text-[10px] text-slate-500">Host physical capabilities</div>
    </div>

    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
        <Zap size={12} className="text-amber-400" />
        Canvas Workload Demands
      </div>
      <div className={classNames("text-sm font-mono font-bold mt-0.5", isDark ? "text-slate-200" : "text-slate-800")}>
        {demandCpu} vCPUs / {demandMem} GB RAM
      </div>
      <div className="text-[10px] text-slate-500">Active pods resource requests</div>
    </div>

    <div className="flex flex-col justify-center sm:items-end">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
        Feasibility Status
      </div>
      <span
        data-testid="cluster-budget-status-badge"
        className={classNames(
          "px-2.5 py-1 rounded-full text-xs font-mono font-bold border uppercase tracking-wider inline-flex items-center gap-1.5",
          getBudgetStatusBadgeClass(statusLevel)
        )}
      >
        <span className="w-2 h-2 rounded-full bg-current" />
        {statusLevel}
      </span>
    </div>
  </div>
);

interface PresetSelectorProps {
  readonly isDark: boolean;
  readonly selectedPreset: string;
  readonly onSelect: (preset: WorkerNodePreset) => void;
}

const getPresetButtonClasses = (isSelected: boolean, isDark: boolean): string => {
  if (isSelected) {
    return "border-sky-500 bg-sky-500/10 text-sky-400 ring-1 ring-sky-500/30";
  }
  if (isDark) {
    return "bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700";
  }
  return "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50";
};

export const WorkerPresetSelector: React.FC<PresetSelectorProps> = ({ isDark, selectedPreset, onSelect }) => (
  <div>
    <div className={classNames("block text-xs font-bold mb-1.5", isDark ? "text-slate-300" : "text-slate-700")}>
      Worker Node Size Preset
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      {WORKER_PRESETS.map((preset) => {
        const isSelected = selectedPreset === preset.id;
        return (
          <button
            type="button"
            key={`preset-btn-${preset.id}`}
            data-testid={`worker-preset-${preset.id}`}
            onClick={() => onSelect(preset)}
            className={classNames(
              "p-2.5 rounded-xl border text-left transition-all",
              getPresetButtonClasses(isSelected, isDark)
            )}
          >
            <div className="font-bold text-xs">{preset.name}</div>
            <div className="text-[11px] font-mono mt-0.5 opacity-90">
              {preset.vCpu} vCPU, {preset.memoryGb} GB RAM
            </div>
          </button>
        );
      })}
    </div>
  </div>
);

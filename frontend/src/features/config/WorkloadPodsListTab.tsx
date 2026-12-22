import React, { useMemo } from 'react';
import { Search, Copy, Check, X } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  filterWorkloadPods,
  getWorkerDistribution,
  WorkloadPodItem,
  WorkerDistributionCount,
} from './workloadPodsModalHelpers';

interface WorkloadPodStatusBadgeProps {
  readonly status: 'Running' | 'Ready' | 'Pending';
}

const WorkloadPodStatusBadge: React.FC<WorkloadPodStatusBadgeProps> = ({ status }) => {
  const isRunning = status === 'Running';
  const isReady = status === 'Ready';

  let badgeColorClass = "bg-amber-500/10 text-amber-400";
  let dotColorClass = "bg-amber-400";

  if (isRunning) {
    badgeColorClass = "bg-emerald-500/10 text-emerald-400";
    dotColorClass = "bg-emerald-400 animate-pulse";
  } else if (isReady) {
    badgeColorClass = "bg-sky-500/10 text-sky-400";
    dotColorClass = "bg-sky-400";
  }

  return (
    <div
      className={classNames(
        "px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider flex items-center gap-1",
        badgeColorClass
      )}
    >
      <span className={classNames("w-1.5 h-1.5 rounded-full", dotColorClass)} />
      {status}
    </div>
  );
};

interface WorkloadPodRowProps {
  readonly pod: WorkloadPodItem;
  readonly colorMode: 'dark' | 'light';
  readonly onCopy: (text: string) => void;
  readonly copiedName: string | null;
}

const WorkloadPodRow: React.FC<WorkloadPodRowProps> = ({
  pod,
  colorMode,
  onCopy,
  copiedName,
}) => {
  const isCopied = copiedName === pod.podName;
  const isDark = colorMode === 'dark';

  return (
    <div
      data-testid={`pod-row-${pod.index}`}
      className={classNames(
        "flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-lg border gap-2.5 transition-all",
        isDark
          ? "bg-slate-950/40 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/60"
          : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/80"
      )}
    >
      {/* Left: Pod Name */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className={classNames("font-mono text-xs font-bold truncate", isDark ? "text-slate-200" : "text-slate-800")}>
          {pod.podName}
        </span>
        <button
          type="button"
          title="Copy Pod Name"
          data-testid={`copy-pod-name-${pod.index}`}
          onClick={() => onCopy(pod.podName)}
          className={classNames(
            "p-1 rounded transition-colors text-[10px] flex items-center gap-1",
            isDark
              ? "hover:bg-slate-800 text-slate-400 hover:text-slate-200"
              : "hover:bg-slate-100 text-slate-500 hover:text-slate-700"
          )}
        >
          {isCopied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
          <span className="sr-only">Copy name</span>
        </button>
      </div>

      {/* Right: Worker Node & Status */}
      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        <div
          data-testid={`pod-worker-badge-${pod.index}`}
          className={classNames(
            "px-2 py-1 rounded-md text-[10px] font-bold font-mono border flex items-center gap-1.5",
            pod.workerInfo.badgeBg,
            pod.workerInfo.badgeText,
            pod.workerInfo.badgeBorder
          )}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          <span>{pod.workerInfo.name.toUpperCase()}</span>
          <span className="opacity-70 text-[9px] font-normal hidden md:inline">
            ({pod.workerInfo.ip})
          </span>
        </div>

        <WorkloadPodStatusBadge status={pod.status} />
      </div>
    </div>
  );
};

interface WorkerSummaryProps {
  readonly distributions: WorkerDistributionCount[];
}

const WorkloadWorkerSummaryBar: React.FC<WorkerSummaryProps> = ({ distributions }) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-eyebrow-sm">
        Worker Distribution:
      </span>
      {distributions.map((item) => (
        <div
          key={`worker-dist-${item.workerId}`}
          data-testid={`worker-summary-${item.workerId}`}
          className={classNames(
            "px-2 py-0.5 rounded text-[10px] font-mono font-bold border flex items-center gap-1.5",
            item.workerInfo.badgeBg,
            item.workerInfo.badgeText,
            item.workerInfo.badgeBorder
          )}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          <span>{item.workerInfo.name}</span>
          <span className="opacity-90 font-extrabold">({item.count} pods)</span>
        </div>
      ))}
    </div>
  );
};

interface WorkloadPodsListTabProps {
  readonly pods: WorkloadPodItem[];
  readonly colorMode: 'dark' | 'light';
  readonly searchQuery: string;
  readonly onSearchChange: (query: string) => void;
  readonly onCopy: (text: string) => void;
  readonly copiedName: string | null;
}

export const WorkloadPodsListTab: React.FC<WorkloadPodsListTabProps> = ({
  pods,
  colorMode,
  searchQuery,
  onSearchChange,
  onCopy,
  copiedName,
}) => {
  const isDark = colorMode === 'dark';
  const distributions = useMemo(() => getWorkerDistribution(pods), [pods]);
  const filteredPods = useMemo(() => filterWorkloadPods(pods, searchQuery), [pods, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Distribution summary */}
      <WorkloadWorkerSummaryBar distributions={distributions} />

      {/* Search Bar */}
      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search pods by name, suffix hash, random char, or worker..."
          data-testid="workload-pods-search-input"
          className={classNames(
            "w-full pl-9 pr-8 py-2 rounded-lg text-xs font-mono border outline-none transition-colors",
            isDark
              ? "bg-slate-950/60 border-slate-800 text-slate-200 placeholder:text-slate-600 focus:border-blue-500"
              : "bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-500"
          )}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear pod search query"
            className={classNames(
              "absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5",
              isDark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Pod List */}
      <div className="space-y-2 pr-1">
        {filteredPods.map((pod) => (
          <WorkloadPodRow
            key={`pod-item-${pod.podName}-${pod.index}`}
            pod={pod}
            colorMode={colorMode}
            onCopy={onCopy}
            copiedName={copiedName}
          />
        ))}

        {filteredPods.length === 0 && (
          <div className="text-center py-8 text-slate-500 text-xs font-medium">
            No pods found matching &ldquo;{searchQuery}&rdquo;
          </div>
        )}
      </div>
    </div>
  );
};

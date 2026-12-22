import React from 'react';
import { Boxes, Settings } from 'lucide-react';
import { classNames } from '@/lib/utils';

export type ModalTabType = 'setup' | 'pods';

/**
 * Returns the workload tab button class for the active/inactive states (dark aware).
 */
export const getWorkloadTabClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) {
    return 'bg-blue-600 text-white shadow-sm';
  }
  if (isDark) {
    return 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60';
  }
  return 'text-slate-600 hover:text-slate-900 hover:bg-slate-100';
};

/**
 * Returns the pod count badge class for the active/inactive states (dark aware).
 */
export const getPodBadgeCountClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) {
    return 'bg-white/20 text-white';
  }
  return isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700';
};

interface WorkloadSidebarMenuProps {
  readonly activeTab: ModalTabType;
  readonly onTabChange: (tab: ModalTabType) => void;
  readonly totalPods: number;
  readonly controllerLabel: string;
  readonly controllerType: string;
  readonly colorMode: 'dark' | 'light';
}

export const WorkloadSidebarMenu: React.FC<WorkloadSidebarMenuProps> = ({
  activeTab,
  onTabChange,
  totalPods,
  controllerLabel,
  controllerType,
  colorMode,
}) => {
  const isDark = colorMode === 'dark';

  return (
    <div
      role="tablist"
      aria-label="Workload Management Tabs"
      className={classNames(
        "w-48 sm:w-52 border-r p-3 space-y-1.5 shrink-0 flex flex-col h-full justify-between select-none",
        isDark ? "bg-slate-950/50 border-slate-800" : "bg-slate-50 border-slate-200"
      )}
    >
      <div className="space-y-1.5">
        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Workload Menu
        </div>

        {/* Tab: Setup */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'setup'}
          data-testid="tab-setup"
          onClick={() => onTabChange('setup')}
          className={classNames(
            "w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
            getWorkloadTabClass(activeTab === 'setup', isDark)
          )}
        >
          <Settings size={15} />
          <span>Setup</span>
        </button>

        {/* Tab: List Pods */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pods'}
          data-testid="tab-pods"
          onClick={() => onTabChange('pods')}
          className={classNames(
            "w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold transition-all text-left",
            getWorkloadTabClass(activeTab === 'pods', isDark)
          )}
        >
          <div className="flex items-center gap-2.5">
            <Boxes size={15} />
            <span>List Pods</span>
          </div>
          <span
            className={classNames(
              "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold",
              getPodBadgeCountClass(activeTab === 'pods', isDark)
            )}
          >
            {totalPods}
          </span>
        </button>
      </div>

      {/* Quick info footer in left sidebar */}
      <div
        className={classNames(
          "p-2.5 rounded-lg border text-[10px] space-y-1 font-mono",
          isDark
            ? "bg-slate-900/40 border-slate-800 text-slate-400"
            : "bg-white border-slate-200 text-slate-600"
        )}
      >
        <div className="font-bold text-[9px] uppercase tracking-wider text-slate-500">
          Workload Info
        </div>
        <div className="truncate">Name: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{controllerLabel}</strong></div>
        <div>Replicas: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{totalPods}</strong></div>
        <div>Type: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{controllerType}</strong></div>
      </div>
    </div>
  );
};

import React from 'react';
import { classNames } from '@/lib/utils';
import { K8sResourceType } from '@/types';
import { getResourceOverviewMeta } from '@/features/workload/attachedResourceOverviewHelpers';

type OverviewMeta = ReturnType<typeof getResourceOverviewMeta>;

export interface AttachedResourceOverviewFooterProps {
  readonly type: K8sResourceType;
  readonly meta: OverviewMeta;
  readonly filteredCount: number;
  readonly allCount: number;
  readonly colorMode: 'dark' | 'light';
  readonly onClose: () => void;
  readonly onAddConfigMap: () => void;
  readonly onAddSecret: () => void;
  readonly onAddHpa: () => void;
  readonly onAddVpa: () => void;
  readonly onAddResourceLimit: () => void;
}

export const AttachedResourceOverviewFooter: React.FC<AttachedResourceOverviewFooterProps> = ({
  type,
  meta,
  filteredCount,
  allCount,
  colorMode,
  onClose,
  onAddConfigMap,
  onAddSecret,
  onAddHpa,
  onAddVpa,
  onAddResourceLimit,
}) => (
  <div className="flex items-center justify-between w-full">
    <span className="mono-muted">
      Showing {filteredCount} of {allCount} {meta.logResourceName}s
    </span>
    <div className="flex items-center gap-2">
      {type === 'ConfigMap' && (
        <button
          type="button"
          onClick={onAddConfigMap}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-teal-600 hover:bg-teal-500 text-white cursor-pointer"
        >
          + Add ConfigMap
        </button>
      )}
      {type === 'Secret' && (
        <button
          type="button"
          onClick={onAddSecret}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
        >
          + Add Secret
        </button>
      )}
      {type === 'HPA' && (
        <button
          type="button"
          data-testid="overview-add-hpa-btn"
          onClick={onAddHpa}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-purple-600 hover:bg-purple-500 text-white cursor-pointer"
        >
          + Add HPA
        </button>
      )}
      {type === 'VPA' && (
        <button
          type="button"
          data-testid="overview-add-vpa-btn"
          onClick={onAddVpa}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
        >
          + Add VPA
        </button>
      )}
      {type === 'ResourceLimit' && (
        <button
          type="button"
          data-testid="overview-add-resource-limit-btn"
          onClick={onAddResourceLimit}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
        >
          + Add Resource Limit
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className={classNames(
          "modal-outline-btn",
          colorMode === 'dark'
            ? "border-slate-700 hover:bg-slate-800 text-slate-300"
            : "border-slate-300 hover:bg-slate-100 text-slate-700"
        )}
      >
        Close
      </button>
    </div>
  </div>
);

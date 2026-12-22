import React from 'react';
import { classNames, getPodQoSClass } from '@/lib/utils';
import { K8sResourceLimitItem } from '@/types';
import type { ProfileDetailColumn } from '@/features/workload/RecordedProfileList';
import { normalizeResourceLimitItem } from '@/features/workload/resourceLimitItems';
import type { ColorMode } from './resourceLimitFormView';

export type ModalMode = 'form' | 'list';

export const RESOURCE_LIMIT_DETAIL_COLUMNS: ProfileDetailColumn[] = [
  {
    key: 'cpu',
    label: 'CPU',
    render: (row) => {
      const item = normalizeResourceLimitItem(row.rawItem as K8sResourceLimitItem);
      return <span className="font-mono">{item.cpuRequest || '-'} / {item.cpuLimit || '-'}</span>;
    },
  },
  {
    key: 'memory',
    label: 'Memory',
    render: (row) => {
      const item = normalizeResourceLimitItem(row.rawItem as K8sResourceLimitItem);
      return <span className="font-mono">{item.memoryRequest || '-'} / {item.memoryLimit || '-'}</span>;
    },
  },
  {
    key: 'qos',
    label: 'QoS',
    render: (row) => {
      const item = normalizeResourceLimitItem(row.rawItem as K8sResourceLimitItem);
      const qos = getPodQoSClass({
        cpuRequest: item.cpuRequest,
        cpuLimit: item.cpuLimit,
        memoryRequest: item.memoryRequest,
        memoryLimit: item.memoryLimit,
      });
      return (
        <span className="text-[9px] badge-chip uppercase font-semibold border-purple-500/30 text-purple-300">
          {qos}
        </span>
      );
    },
  },
];

export const ResourceLimitFooter: React.FC<{
  readonly mode: ModalMode;
  readonly colorMode: ColorMode;
  readonly isFormInvalid: boolean;
  readonly editingItemId?: string;
  readonly saveLabel?: string;
  readonly onNew: () => void;
  readonly onClose: () => void;
  readonly onSave: () => void;
}> = ({ mode, colorMode, isFormInvalid, editingItemId, saveLabel, onNew, onClose, onSave }) => {
  if (mode === 'list') {
    return (
      <div className="flex items-center justify-between w-full">
        <button
          type="button"
          onClick={onNew}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all cursor-pointer"
        >
          + New Resource Limit
        </button>
        <button
          type="button"
          onClick={onClose}
          className={classNames(
            'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
            colorMode === 'dark'
              ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
              : 'border-slate-300 hover:bg-slate-100 text-slate-700'
          )}
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        className={classNames(
          'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
          colorMode === 'dark'
            ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
            : 'border-slate-300 hover:bg-slate-100 text-slate-700'
        )}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isFormInvalid}
        className={classNames(
          'px-4 py-1.5 rounded-lg text-xs font-semibold shadow-md transition-all',
          isFormInvalid
            ? 'bg-purple-600/50 text-slate-400 cursor-not-allowed opacity-60'
            : 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer'
        )}
      >
        {saveLabel ?? (editingItemId ? 'Update Resource Limit' : 'Attach Resource Limit')}
      </button>
    </div>
  );
};

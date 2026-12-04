import React from 'react';
import { Gauge, Link2, Copy, Pencil, SlidersHorizontal, Plus, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { useFlowStore } from '@/store';
import { cn } from '@/lib/utils';
import { K8sResourceLimitItem } from '@/types';
import { normalizeResourceLimitItem } from '@/lib/resourceLimitItems';

interface ResourceLimitLibraryModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeLabel?: string;
  readonly activeItemId?: string;
  readonly items: readonly K8sResourceLimitItem[];
  readonly onAttach: (item: K8sResourceLimitItem) => void;
  readonly onDuplicate: (item: K8sResourceLimitItem) => void;
  readonly onEdit: (item: K8sResourceLimitItem) => void;
  readonly onCustomize: (item: K8sResourceLimitItem) => void;
  readonly onDelete: (item: K8sResourceLimitItem) => void;
  readonly onCreate: () => void;
}

const getItemSummary = (item: K8sResourceLimitItem): string => {
  const normalized = normalizeResourceLimitItem(item);
  return `CPU ${normalized.cpuRequest || '-'}/${normalized.cpuLimit || '-'} · Mem ${normalized.memoryRequest || '-'}/${normalized.memoryLimit || '-'}`;
};

/**
 * Lists reusable Resource Limit library items with attach, edit, duplicate and
 * node-local override actions.
 */
export const ResourceLimitLibraryModal: React.FC<ResourceLimitLibraryModalProps> = ({
  isOpen,
  onClose,
  targetNodeLabel,
  activeItemId,
  items,
  onAttach,
  onDuplicate,
  onEdit,
  onCustomize,
  onDelete,
  onCreate,
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);

  if (!isOpen) return null;

  const footer = (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={() => {
          onClose();
          onCreate();
        }}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 transition-all shadow-sm cursor-pointer"
      >
        <Plus size={14} /> New Resource Limit
      </button>
      <button
        type="button"
        onClick={onClose}
        className={cn(
          'modal-outline-btn',
          colorMode === 'dark'
            ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
            : 'border-slate-300 hover:bg-slate-100 text-slate-700'
        )}
      >
        Close
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Resource Limit Library"
      subtitle={targetNodeLabel
        ? `Shared profiles across canvases · reuse on ${targetNodeLabel}`
        : 'Reusable CPU and memory profiles shared across all canvases'}
      icon={Gauge}
      iconColorClass="text-purple-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={footer}
    >
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="text-center py-6 text-slate-400 text-xs">
            No saved profiles yet. Create one to reuse it across workloads and canvases.
          </div>
        ) : items.map((item) => {
          const isActive = item.id === activeItemId;
          return (
            <div
              key={`resource-limit-library-${item.id}`}
              className={cn(
                'p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors',
                colorMode === 'dark'
                  ? 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300',
                isActive && 'border-purple-500/60'
              )}
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs truncate text-purple-400">{item.name}</span>
                  {isActive && (
                    <span className="text-[9px] badge-chip uppercase border-purple-500/30 text-purple-300">
                      Active
                    </span>
                  )}
                </div>
                <span className="mono-muted block truncate">{getItemSummary(item)}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0 border-l pl-2 border-slate-700/40">
                <button
                  type="button"
                  onClick={() => onAttach(item)}
                  title="Reuse on this node"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors cursor-pointer"
                >
                  <Link2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onCustomize(item)}
                  title="Override values for this node only"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  title="Edit shared profile (updates every user)"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors cursor-pointer"
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicate(item)}
                  title="Duplicate profile"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors cursor-pointer"
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item)}
                  title="Delete from library"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
};

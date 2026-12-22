import { LayoutGrid, Rows3 } from 'lucide-react';
import { PodLayoutMode } from '@/types';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';

export interface WorkloadPodLayoutToggleProps {
  readonly nodeId: string;
  readonly mode?: PodLayoutMode;
  readonly colorMode: string;
  readonly className?: string;
}

/** Switches a workload card between vertical and grid presentation of its child Pods. */
export const WorkloadPodLayoutToggle = ({
  nodeId,
  mode = 'vertical',
  colorMode,
  className = '',
}: WorkloadPodLayoutToggleProps) => {
  const nextMode: PodLayoutMode = mode === 'grid' ? 'vertical' : 'grid';
  const label = nextMode === 'grid'
    ? `Show Pods in a grid for ${nodeId}`
    : `Show Pods vertically for ${nodeId}`;
  const Icon = nextMode === 'grid' ? LayoutGrid : Rows3;

  return (
    <button
      type="button"
      data-testid={`pod-layout-toggle-${nodeId}`}
      aria-label={label}
      aria-pressed={mode === 'grid'}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        useFlowStore.getState().updateNodeData(nodeId, { podLayoutMode: nextMode });
      }}
      onMouseDown={(event) => event.stopPropagation()}
      className={classNames(
        'nodrag nopan nowheel p-1 rounded transition-all',
        colorMode === 'dark'
          ? 'hover:bg-slate-700 text-slate-500 hover:text-violet-400'
          : 'hover:bg-slate-100 text-slate-400 hover:text-violet-500',
        className
      )}
    >
      <Icon size={12} />
    </button>
  );
};

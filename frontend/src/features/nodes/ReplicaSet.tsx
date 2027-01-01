import { memo } from 'react';
import { NodeProps, NodeResizer, Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { useReplicaSetNodeHandler } from './useReplicaSetNode';
import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import {
  getContainerChildren,
  getContainerFloorSize,
  getPodLayoutMode,
} from '@/features/canvas/deploymentYogaLayout';
import { useNodeResize } from '@/hooks/useNodeEditor';
import { classNames } from '@/lib/utils';
import { WorkloadPodLayoutToggle } from './WorkloadPodLayoutToggle';
import { AttachedResourcesFooter } from './AttachedResourcesFooter';
import { ForbiddenOverlay } from './ForbiddenOverlay';
import { QuickConnectArrows } from './QuickConnectArrows';
import { NodeHandles } from './NodeHandles';

/**
 * ReplicaSet node card with quick-connect target ring and standard NodeHandles.
 */
export const ReplicaSetNode = memo(({ selected, data, id }: NodeProps<Node<K8sNodeData>>) => {
  const { containerClass, badgeClass, colorMode } = useReplicaSetNodeHandler(selected);
  const isQuickConnectTarget = useFlowStore((state) => state.quickConnectTargetNodeId === id);
  const { handleNodeResize, handleNodeResizeStop } = useNodeResize(id, 'ReplicaSet');

  // Keep the same child-aware stop limit as Deployment cards.
  const { minResizeWidth, minResizeHeight } = useFlowStore(
    useShallow((state) => {
      const childPods = getContainerChildren(state.nodes, id);
      const resizeFloor = getContainerFloorSize(childPods, data, getPodLayoutMode(data));
      return {
        minResizeWidth: Math.max(180, Math.ceil(resizeFloor.width)),
        minResizeHeight: Math.max(100, Math.ceil(resizeFloor.height)),
      };
    })
  );

  return (
    <div className={classNames(
      containerClass,
      isQuickConnectTarget && "ring-4 ring-emerald-400/80 shadow-[0_0_24px_rgba(52,211,153,0.6)] animate-pulse"
    )}>
      <ForbiddenOverlay nodeType="ReplicaSet" data={data} />
      <QuickConnectArrows nodeId={id} color="emerald" />
      <NodeResizer
        minWidth={minResizeWidth}
        minHeight={minResizeHeight}
        isVisible={selected}
        lineClassName="border-emerald-500/40"
        handleClassName="w-2 h-2 bg-white border-2 border-emerald-500 rounded"
        onResize={handleNodeResize}
        onResizeEnd={handleNodeResizeStop}
      />

      <div className="absolute -top-6 left-2 flex items-center gap-2">
        <span className={badgeClass}>
          ReplicaSet: {data.label}
        </span>
        {data.replicas > 1 && (
          <span className="text-[10px] font-bold text-emerald-500">
            x{data.replicas}
          </span>
        )}
      </div>

      <div className="absolute top-1 right-2 z-10">
        <WorkloadPodLayoutToggle
          nodeId={id}
          mode={getPodLayoutMode(data)}
          colorMode={colorMode}
          className="opacity-70 hover:opacity-100"
        />
      </div>

      <div className="flex-1" />

      <AttachedResourcesFooter data={data} nodeId={id} />
      <NodeHandles color="emerald" />
    </div>
  );
});

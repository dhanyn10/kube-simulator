import { memo } from 'react';
import { NodeProps, NodeResizer, Node } from '@xyflow/react';
import { Layers } from 'lucide-react';
import { K8sNodeData } from '@/types';
import { useReplicaSetNodeHandler } from './useReplicaSetNode';
import { useFlowStore } from '@/store';
import { useNodeRename } from '@/hooks/useNodeEditor';
import { NodeRenameInput } from './NodeRenameInput';
import { NodeActionButtons } from './NodeActionButtons';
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
  const { containerClass, colorMode } = useReplicaSetNodeHandler(selected);
  const isQuickConnectTarget = useFlowStore((state) => state.quickConnectTargetNodeId === id);
  const { handleNodeResize, handleNodeResizeStop } = useNodeResize(id, 'ReplicaSet');
  const {
    isEditing,
    setIsEditing,
    editValue,
    setEditValue,
    inputRef,
    handleRename,
    onKeyDown,
    errorMessage,
  } = useNodeRename(data.label, data.onRename, { nodeId: id, type: 'ReplicaSet' });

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

      <div className="absolute -top-3 left-8 flex items-center gap-2 z-10 min-w-0">
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md font-bold text-[10px] text-white uppercase shadow-lg transition-transform group-hover:scale-105 shrink-0 bg-emerald-600">
          <Layers size={12} className="text-emerald-100" />
          REPLICASET
        </span>
        <NodeRenameInput
          isEditing={isEditing}
          setIsEditing={setIsEditing}
          editValue={editValue}
          setEditValue={setEditValue}
          inputRef={inputRef}
          handleRename={handleRename}
          onKeyDown={onKeyDown}
          colorMode={colorMode}
          label={data.label}
          errorMessage={errorMessage}
          inputClassName={colorMode === 'dark' ? "text-emerald-300 border-emerald-500" : "text-emerald-700 border-emerald-400"}
          buttonClassName={colorMode === 'dark' ? "text-emerald-300" : "text-emerald-700"}
          className="text-sm"
        />
        {data.replicas > 1 && (
          <span className="text-[10px] font-bold text-emerald-500">
            x{data.replicas}
          </span>
        )}
      </div>

      <div className="absolute top-2 right-2 z-10 flex items-center gap-0.5">
        <WorkloadPodLayoutToggle
          nodeId={id}
          mode={getPodLayoutMode(data)}
          colorMode={colorMode}
          className="opacity-70 hover:opacity-100"
        />
        <NodeActionButtons id={id} onDelete={data.onDelete} colorMode={colorMode} />
      </div>

      <div className="flex-1" />

      <AttachedResourcesFooter data={data} nodeId={id} />
      <NodeHandles color="emerald" />
    </div>
  );
});

import { memo } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';
import { AttachedResourcesFooter } from './AttachedResourcesFooter';
import { K8sNodeData } from '@/types';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import {
  getContainerChildren,
  getContainerFloorSize,
  getPodLayoutMode,
} from '@/features/canvas/deploymentYogaLayout';
import { QuickConnectArrows } from './QuickConnectArrows';
import { NodeHandles } from './NodeHandles';
import { useNodeRename, useNodeResize } from '@/hooks/useNodeEditor';
import { useNodeStyles } from '@/hooks/useNodeStyles';
import { checkShowHPAWarning } from './deploymentNodeHelpers';
import { NodeActionButtons } from './NodeActionButtons';
import { NodeRenameInput } from './NodeRenameInput';
import { WorkloadPodLayoutToggle } from './WorkloadPodLayoutToggle';
import { ForbiddenOverlay } from './ForbiddenOverlay';

const getRoleDragClass = (isRoleDragging: boolean, nodeType: string, isHovered?: boolean): string => {
  if (!isRoleDragging) return '';
  const isCompatible = ['Pod', 'Deployment', 'StatefulSet', 'Service', 'Namespace', 'Ingress', 'HPA', 'PVC'].includes(nodeType);
  if (!isCompatible) return 'role-drag-outside-ns';
  return isHovered ? 'role-drag-inside-ns' : '';
};

const getDeploymentBorderClass = (selected: boolean | undefined, colorMode: 'dark' | 'light'): string => {
  if (!selected) return 'hover:border-slate-700';
  return colorMode === 'dark'
    ? 'border-violet-500 ring-4 ring-violet-500/10'
    : 'border-violet-400 ring-4 ring-violet-400/10';
};

const getBadgeColor = (data: K8sNodeData): string => {
  if (data.isHovered) return 'bg-violet-400';
  if (data.isDetaching) return 'bg-red-500';
  return 'bg-violet-600';
};

/**
 * Deployment node card: shows HPA warning (via `checkShowHPAWarning`), auto-scales children,
 * with hover/detach visual states and worker node assignment row.
 */
export const DeploymentNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const draggingSidebarItem = useFlowStore((state) => state.draggingSidebarItem);
  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);
  const { transitionClasses } = useNodeStyles(props.id);

  const showHPAWarning = checkShowHPAWarning(props.id, data, edges, nodes, savedResourceLimits);
  const roleDragClass = getRoleDragClass(draggingSidebarItem === 'Role' || draggingSidebarItem === 'ConfigMap' || draggingSidebarItem === 'HPA', props.type || 'Deployment', data.isHovered);

  const { isEditing, setIsEditing, editValue, setEditValue, inputRef, handleRename, onKeyDown, errorMessage } =
    useNodeRename(data.label, data.onRename, { nodeId: props.id, type: props.type || 'Deployment' });

  const { handleNodeResize, handleNodeResizeStop } = useNodeResize(props.id, props.type);

  // React Flow enforces this during the drag, so the handle stops at the child-aware floor.
  const childPods = getContainerChildren(nodes, props.id);
  const resizeFloor = getContainerFloorSize(childPods, data, getPodLayoutMode(data));
  const minResizeWidth = Math.max(218, Math.ceil(resizeFloor.width));
  const minResizeHeight = Math.max(152, Math.ceil(resizeFloor.height));

  const borderClass = getDeploymentBorderClass(props.selected, colorMode);
  const badgeColor = getBadgeColor(data);
  const isDarkMode = colorMode === 'dark';
  const isQuickConnectTarget = useFlowStore((state) => state.quickConnectTargetNodeId === props.id);

  return (
    <div className={classNames(
      "group relative border-2 border-dashed rounded-xl p-6 cursor-grab w-full h-full flex flex-col min-h-[140px]",
      transitionClasses,
      "transition-colors duration-200",
      isDarkMode ? "bg-violet-600/5 border-slate-800" : "bg-violet-50/30 border-slate-300",
      borderClass,
      data.isHovered && "border-solid border-violet-400 bg-violet-500/20 ring-8 ring-violet-500/30 shadow-[0_0_30px_rgba(139,92,246,0.4)]",
      data.isDetaching && "border-solid border-red-500 bg-red-500/20 ring-8 ring-red-500/30 shadow-[0_0_30px_rgba(239,68,68,0.4)]",
      isQuickConnectTarget && "ring-4 ring-emerald-400/80 shadow-[0_0_24px_rgba(52,211,153,0.6)] animate-pulse",
      roleDragClass
    )}>
      <ForbiddenOverlay nodeType={props.type || 'Deployment'} data={data} />
      <QuickConnectArrows nodeId={props.id} color="violet" />
      <NodeResizer
        minWidth={minResizeWidth}
        minHeight={minResizeHeight}
        isVisible={props.selected}
        lineClassName="border-violet-500"
        handleClassName="h-2 w-2 bg-white border-2 border-violet-500 rounded"
        onResize={handleNodeResize}
        onResizeEnd={handleNodeResizeStop}
      />

      <div className="absolute -top-3 left-6 flex items-center gap-2">
        <span className={classNames(
          "text-[9px] px-2 py-0.5 rounded-sm font-bold tracking-tighter text-white uppercase shadow-sm",
          badgeColor
        )}>
          {props.type === 'StatefulSet' || data.workloadType === 'StatefulSet' ? 'STATEFULSET' : 'DEPLOYMENT'}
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
          inputClassName={isDarkMode ? "text-violet-300 border-violet-500" : "text-violet-700 border-violet-400"}
          buttonClassName={isDarkMode ? "text-violet-300" : "text-violet-700"}
        />
      </div>

      <div className={classNames("absolute top-3 left-6 text-[9px] font-mono", isDarkMode ? "text-violet-400/60" : "text-violet-600/70")}>
        replicas: {data.replicas || 0}
      </div>

      <div className="absolute top-2 right-2 z-10 flex items-center gap-0.5">
        <WorkloadPodLayoutToggle
          nodeId={props.id}
          mode={getPodLayoutMode(data)}
          colorMode={colorMode}
          className="opacity-0 group-hover:opacity-100"
        />
        <NodeActionButtons
          id={props.id}
          onDelete={data.onDelete}
          colorMode={colorMode}
        />
      </div>

      {showHPAWarning && (
        <div className="absolute -top-10 left-0 right-0 animate-pulse flex justify-center z-[1]">
          <div className="bg-amber-500 text-white text-[8px] font-bold px-2 py-1 rounded shadow-lg flex items-center gap-1">
            <span className="text-xs">⚠️</span> HPA ACTIVE: REQUESTS REQUIRED
          </div>
        </div>
      )}

      <div className="pointer-events-none text-[9px] uppercase tracking-[0.2em] font-black text-center italic opacity-40 mb-1 mt-auto shrink-0 pb-1">
        <span className={isDarkMode ? "text-slate-700" : "text-slate-400"}>
          Workload Zone
        </span>
      </div>

      <AttachedResourcesFooter data={data} nodeId={props.id} />

      <NodeHandles color="violet" />
    </div>
  );
});

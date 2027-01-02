import { memo } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';
import { Layers } from 'lucide-react';
import { BaseNode } from './BaseNode';
import { K8sNodeData } from '@/types';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import {
  getContainerChildren,
  getContainerFloorSize,
  getPodLayoutMode,
} from '@/features/canvas/deploymentYogaLayout';
import { useNodeResize } from '@/hooks/useNodeEditor';
import { checkShowHPAWarning } from './deploymentNodeHelpers';
import { WorkloadPodLayoutToggle } from './WorkloadPodLayoutToggle';
import { NodeWarningBanner } from './NodeWarningBanner';

const getBadgeColor = (data: K8sNodeData): string => {
  if (data.isHovered) return 'bg-violet-400';
  if (data.isDetaching) return 'bg-red-500';
  return 'bg-violet-600';
};

/**
 * Deployment/StatefulSet node card built on the shared BaseNode wrapper.
 * Adds workload container chrome, HPA warning, replica count, pod layout toggle and resizer.
 */
export const DeploymentNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDarkMode = colorMode === 'dark';
  const nodeType = props.type || data.workloadType || 'Deployment';

  const showHPAWarning = useFlowStore((state) =>
    checkShowHPAWarning(props.id, data, state.edges, state.nodes, state.savedResourceLimits)
  );

  const { handleNodeResize, handleNodeResizeStop } = useNodeResize(props.id, props.type);

  // React Flow enforces this during the drag, so the handle stops at the child-aware floor.
  const { minResizeWidth, minResizeHeight } = useFlowStore(
    useShallow((state) => {
      const childPods = getContainerChildren(state.nodes, props.id);
      const resizeFloor = getContainerFloorSize(childPods, data, getPodLayoutMode(data));
      return {
        minResizeWidth: Math.max(218, Math.ceil(resizeFloor.width)),
        minResizeHeight: Math.max(152, Math.ceil(resizeFloor.height)),
      };
    })
  );

  const badgeText = props.type === 'StatefulSet' || data.workloadType === 'StatefulSet'
    ? 'STATEFULSET'
    : 'DEPLOYMENT';
  const badgeColor = getBadgeColor(data);

  return (
    <BaseNode
      {...props}
      data={data}
      title={(
        <span className={classNames(
          "flex items-center gap-1.5 px-2.5 py-1 rounded-md font-bold text-[10px] text-white uppercase shadow-lg transition-transform group-hover:scale-105 shrink-0",
          badgeColor
        )}>
          <Layers size={12} className="text-violet-100" />
          {badgeText}
        </span>
      )}
      icon={Layers}
      color="violet"
      id={props.id}
      type={nodeType}
      variant="workload"
      copies={data.replicas || 0}
      renameInputClassName={isDarkMode ? "text-violet-300 border-violet-500" : "text-violet-700 border-violet-400"}
      renameButtonClassName={isDarkMode ? "text-violet-300" : "text-violet-700"}
      headerActions={(
        <WorkloadPodLayoutToggle
          nodeId={props.id}
          mode={getPodLayoutMode(data)}
          colorMode={colorMode}
          className="opacity-0 group-hover:opacity-100"
        />
      )}
      resizer={(
        <NodeResizer
          minWidth={minResizeWidth}
          minHeight={minResizeHeight}
          isVisible={props.selected}
          lineClassName="border-violet-500"
          handleClassName="h-2 w-2 bg-white border-2 border-violet-500 rounded"
          onResize={handleNodeResize}
          onResizeEnd={handleNodeResizeStop}
        />
      )}
    >
      {showHPAWarning && (
        <NodeWarningBanner className="animate-pulse">
          HPA ACTIVE: REQUESTS REQUIRED
        </NodeWarningBanner>
      )}

      <div className={classNames("text-[9px] font-mono", isDarkMode ? "text-violet-400/60" : "text-violet-600/70")}>
        replicas: {data.replicas || 0}
      </div>

      <div className="pointer-events-none text-[9px] uppercase tracking-[0.2em] font-black text-center italic opacity-40 mb-1 mt-auto shrink-0 pb-1">
        <span className={isDarkMode ? "text-slate-700" : "text-slate-400"}>
          Workload Zone
        </span>
      </div>
    </BaseNode>
  );
});

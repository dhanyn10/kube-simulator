import { memo, useCallback } from 'react';
import { NodeProps, Handle, Position } from '@xyflow/react';
import { ArrowsFromAxisHorizontalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { classNames } from '@/lib/utils';
import { HPA_SCALE_DOWN_STABILIZATION_TICKS } from '@/features/simulation/simulationTraffic';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/domain/k8s/hpaConfig';
import { getHpaResourceStatus } from '@/domain/k8s/resourceLimitHelpers';
import { ProgressBar } from '@/features/monitoring/ProgressBar';
import { NodeMetricRow } from './NodeMetricRow';
import { NodeWarningBanner } from './NodeWarningBanner';
import {
  getEdgeGraphIndex,
  getNodeGraphIndex,
  type EdgeGraphIndex,
  type NodeGraphIndex,
} from '@/domain/k8s/nodeGraphIndex';

const SCALE_WORKLOAD_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const hasScaleWorkload = (nodeIndex: NodeGraphIndex): boolean =>
  nodeIndex.hasType('Deployment') || nodeIndex.hasType('StatefulSet') || nodeIndex.hasType('ReplicaSet');

const findConnectedWorkload = (
  nodeIndex: NodeGraphIndex,
  edgeIndex: EdgeGraphIndex,
  nodeId: string
) => {
  const connectedEdge = edgeIndex.getFirstBySource(nodeId);
  const targetNode = connectedEdge ? nodeIndex.getById(connectedEdge.target) : undefined;
  return targetNode && SCALE_WORKLOAD_TYPES.has(targetNode.type || '') ? targetNode : undefined;
};

/**
 * HPA node card: displays autoscaler target CPU, min/max replicas, connection status.
 */
export const HPANode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const { hasWorkload, showWarning, stabilizationTicks } = useFlowStore(
    useShallow((state) => {
      const nodeIndex = getNodeGraphIndex(state.nodes);
      const edgeIndex = getEdgeGraphIndex(state.edges);
      const workloadExists = hasScaleWorkload(nodeIndex);
      const targetWorkload = findConnectedWorkload(nodeIndex, edgeIndex, props.id);
      const targetData = targetWorkload?.data as K8sNodeData | undefined;
      // Must match validateHpaTargets(): only requests for configured metrics are required.
      const hasLimits = targetWorkload
        ? getHpaResourceStatus(
          targetData,
          state.savedResourceLimits,
          [data as { targetCPU?: number; targetMemory?: number }]
        ).valid
        : true;
      return {
        hasWorkload: workloadExists,
        // Only a real scaleable workload can trigger the limits warning.
        showWarning: Boolean(targetWorkload && !hasLimits),
        stabilizationTicks: Number(targetData?.lowCpuTicks) || 0,
      };
    })
  );

  const isValidConnection = useCallback(
    (connection: any) => {
      const target = getNodeGraphIndex(useFlowStore.getState().nodes).getById(connection.target);
      return Boolean(target && SCALE_WORKLOAD_TYPES.has(target.type || ''));
    },
    []
  );

  const isStabilizing = stabilizationTicks > 0 && stabilizationTicks < HPA_SCALE_DOWN_STABILIZATION_TICKS;

  const currentCPU = data.currentCPU || 0;
  const targetCPU = data.targetCPU || HPA_DEFAULT_TARGET_CPU;
  const isOverThreshold = currentCPU > targetCPU;
  const loadColor = isOverThreshold ? 'text-red-500' : 'text-emerald-500';
  const barColor = isOverThreshold
    ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]'
    : 'bg-emerald-500';

  return (
    <SimpleResourceNode
      {...props}
      title="HPA"
      icon={ArrowsFromAxisHorizontalIcon}
      color="fuchsia"
      hideDefaultHandles
    >
      {showWarning && (
        <NodeWarningBanner className="animate-bounce">
          Missing Resource Requests on Target
        </NodeWarningBanner>
      )}

      {data.displaySettings?.replicas !== false && (
        <div className="space-y-1 mt-1">
          <NodeMetricRow
            label="min:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-fuchsia-500 font-bold"
          >
            {data.minReplicas || HPA_DEFAULT_MIN_REPLICAS}
          </NodeMetricRow>
          <NodeMetricRow
            label="max:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-fuchsia-500 font-bold"
          >
            {data.maxReplicas ?? HPA_DEFAULT_MAX_REPLICAS}
          </NodeMetricRow>
        </div>
      )}

      {isStabilizing && (
        <div className="mt-1 text-[8px] font-mono font-bold text-amber-500">
          Stabilizing {stabilizationTicks}/{HPA_SCALE_DOWN_STABILIZATION_TICKS}
        </div>
      )}

      {data.displaySettings?.targetMemory !== false && (
        <ProgressBar
          label="Target Mem"
          value={data.targetMemory || 50}
          color="bg-purple-500"
          subLabel={`${data.targetMemory || 50}%`}
          colorMode={colorMode}
          className="mt-1 pt-1"
        />
      )}

      {data.displaySettings?.targetCPU !== false && (
        <div className="mt-auto pt-2 border-t border-slate-700/30">
          <div className="flex justify-between items-center mb-1">
            <span className="text-[8px] uppercase font-bold text-slate-500">Current Load</span>
            <span className={classNames('text-[9px] font-mono font-bold', loadColor)}>{currentCPU}%</span>
          </div>
          <ProgressBar
            value={currentCPU}
            height="h-1.5"
            color={barColor}
            colorMode={colorMode}
            barClassName="mb-3"
          />

          <ProgressBar
            label="Target CPU Threshold"
            value={targetCPU}
            color="bg-fuchsia-500"
            subLabel={`${targetCPU}%`}
            colorMode={colorMode}
            className="mt-0.5"
          />
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-s"
        style={{ left: '50%', bottom: 0, transform: 'translate(-50%, 50%)' }}
        className={classNames('!bg-fuchsia-500 !w-2 !h-2', !hasWorkload && 'opacity-20 pointer-events-none')}
        isValidConnection={isValidConnection}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-s"
        style={{ top: '50%', right: 0, transform: 'translate(50%, -50%)' }}
        className={classNames('!bg-fuchsia-500 !w-2 !h-2', !hasWorkload && 'opacity-20 pointer-events-none')}
        isValidConnection={isValidConnection}
      />
    </SimpleResourceNode>
  );
});

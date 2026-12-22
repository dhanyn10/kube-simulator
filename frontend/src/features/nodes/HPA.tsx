import { memo, useCallback } from 'react';
import { NodeProps, Handle, Position } from '@xyflow/react';
import { ArrowsFromAxisHorizontalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { HPA_SCALE_DOWN_STABILIZATION_TICKS } from '@/features/simulation/simulationTraffic';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/features/workload/hpaConfig';
import { getHpaResourceStatus } from '@/features/workload/resourceLimitHelpers';
import { ProgressBar } from '@/features/monitoring/ProgressBar';

const SCALE_WORKLOAD_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/**
 * HPA node card: displays autoscaler target CPU, min/max replicas, connection status.
 */
export const HPANode = memo((props: NodeProps) => {
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);
  const hasWorkload = nodes.some((n: any) => SCALE_WORKLOAD_TYPES.has(n.type));

  const connectedEdge = edges.find((e) => e.source === props.id);
  const targetNode = connectedEdge ? nodes.find((n) => n.id === connectedEdge.target) : null;
  const targetWorkload = targetNode && SCALE_WORKLOAD_TYPES.has(targetNode.type) ? targetNode : null;

  const targetData = targetWorkload?.data as K8sNodeData | undefined;
  // Must match validateHpaTargets(): only requests for configured metrics are required.
  const hasLimits = getHpaResourceStatus(
    targetData,
    savedResourceLimits,
    [data as { targetCPU?: number; targetMemory?: number }]
  ).valid;
  // Only a real scaleable workload can trigger the limits warning.
  const showWarning = Boolean(targetWorkload && !hasLimits);

  const isValidConnection = useCallback(
    (connection: any) => {
      const target = nodes.find((n: any) => n.id === connection.target);
      return Boolean(target && SCALE_WORKLOAD_TYPES.has(target.type));
    },
    [nodes]
  );

  const stabilizationTicks = Number(targetData?.lowCpuTicks) || 0;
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
        <div className="absolute -top-10 left-0 right-0 animate-bounce flex justify-center z-[1]">
          <div className="bg-amber-500 text-white text-[8px] font-bold px-2 py-1 rounded shadow-lg flex items-center gap-1 whitespace-nowrap">
            <span className="text-xs">âš ï¸</span> Missing Resource Requests on Target
          </div>
        </div>
      )}

      {data.displaySettings?.replicas !== false && (
        <div className="space-y-1 mt-1">
          <div className="node-metric-row">
            <span className={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}>min:</span>
            <span className="text-fuchsia-500 font-bold">{data.minReplicas || HPA_DEFAULT_MIN_REPLICAS}</span>
          </div>
          <div className="node-metric-row">
            <span className={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}>max:</span>
            <span className="text-fuchsia-500 font-bold">{data.maxReplicas ?? HPA_DEFAULT_MAX_REPLICAS}</span>
          </div>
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

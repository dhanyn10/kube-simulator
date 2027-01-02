import { memo, useCallback } from 'react';
import { NodeProps, Handle, Position } from '@xyflow/react';
import { ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { classNames } from '@/lib/utils';
import { NodeMetricRow } from './NodeMetricRow';
import { NodeWarningBanner } from './NodeWarningBanner';
import { useNodeRuntime } from '@/hooks/useNodeRuntime';
import {
  getEdgeGraphIndex,
  getNodeGraphIndex,
} from '@/domain/k8s/nodeGraphIndex';
import {
  findConnectedScaleWorkload,
  isValidScaleWorkloadConnectionTarget,
} from '@/domain/k8s/autoscalerWorkloadHelpers';

/**
 * VPA node card: shows the configured update mode and whether it is connected
 * to a workload it can vertically scale.
 */
export const VPANode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const { targetLabel, targetWorkloadId, fallbackCpu, fallbackMemory, fallbackSamples } = useFlowStore(
    useShallow((state) => {
      const nodeIndex = getNodeGraphIndex(state.nodes);
      const edgeIndex = getEdgeGraphIndex(state.edges);
      const targetWorkload = findConnectedScaleWorkload(nodeIndex, edgeIndex, props.id);
      const targetData = targetWorkload?.data as K8sNodeData | undefined;
      return {
        targetLabel: targetWorkload
          ? String(targetWorkload.data?.label || targetWorkload.id)
          : null,
        targetWorkloadId: targetWorkload ? String(targetWorkload.id) : null,
        fallbackCpu: targetData?.vpaRecommendedCpu || '—',
        fallbackMemory: targetData?.vpaRecommendedMemory || '—',
        fallbackSamples: targetData?.vpaSampleCount ?? 0,
      };
    })
  );
  const targetRuntime = useNodeRuntime(targetWorkloadId);
  const recommendedCpu = targetRuntime?.vpaRecommendedCpu ?? fallbackCpu;
  const recommendedMemory = targetRuntime?.vpaRecommendedMemory ?? fallbackMemory;
  const sampleCount = targetRuntime?.vpaSampleCount ?? fallbackSamples;

  const isValidConnection = useCallback(
    (connection: any) =>
      isValidScaleWorkloadConnectionTarget(useFlowStore.getState().nodes, connection?.target),
    []
  );

  const updateMode = data.updateMode || 'Off';
  const isConnected = targetLabel !== null;

  return (
    <SimpleResourceNode
      {...props}
      title="VPA"
      icon={ArrowsFromAxisVerticalIcon}
      color="emerald"
      hideDefaultHandles
    >
      {!isConnected && (
        <NodeWarningBanner>Not connected to a workload</NodeWarningBanner>
      )}

      <div className="space-y-1 mt-1">
        <NodeMetricRow
          label="mode:"
          labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
          valueClassName="text-emerald-500 font-bold"
        >
          {updateMode}
        </NodeMetricRow>
        <NodeMetricRow
          label="target:"
          labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
          valueClassName={classNames('font-bold truncate', targetLabel ? 'text-emerald-500' : 'text-slate-500')}
        >
          {targetLabel || '—'}
        </NodeMetricRow>
      </div>

      {isConnected && (
        <div className="mt-1 pt-1 border-t border-slate-700/30 space-y-1">
          <NodeMetricRow
            label="rec CPU:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-emerald-500 font-bold"
          >
            {recommendedCpu}
          </NodeMetricRow>
          <NodeMetricRow
            label="rec Mem:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-emerald-500 font-bold"
          >
            {recommendedMemory}
          </NodeMetricRow>
          <NodeMetricRow
            label="samples:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-slate-400 font-bold"
          >
            {sampleCount}
          </NodeMetricRow>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-s"
        style={{ left: '50%', bottom: 0, transform: 'translate(-50%, 50%)' }}
        className="!bg-emerald-500 !w-2 !h-2"
        isValidConnection={isValidConnection}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-s"
        style={{ top: '50%', right: 0, transform: 'translate(50%, -50%)' }}
        className="!bg-emerald-500 !w-2 !h-2"
        isValidConnection={isValidConnection}
      />
    </SimpleResourceNode>
  );
});

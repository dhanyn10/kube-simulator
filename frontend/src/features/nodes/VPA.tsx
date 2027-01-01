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
import {
  getEdgeGraphIndex,
  getNodeGraphIndex,
  type EdgeGraphIndex,
  type NodeGraphIndex,
} from '@/domain/k8s/nodeGraphIndex';

const SCALE_WORKLOAD_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const resolveConnectedNodeId = (
  edge: { source: string; target: string } | undefined,
  nodeId: string
): string | null => {
  if (!edge) return null;
  return edge.source === nodeId ? edge.target : edge.source;
};

const findConnectedWorkload = (
  nodeIndex: NodeGraphIndex,
  edgeIndex: EdgeGraphIndex,
  nodeId: string
) => {
  const connectedEdge = edgeIndex.getFirstByNode(nodeId);
  const connectedId = resolveConnectedNodeId(connectedEdge, nodeId);
  const targetNode = connectedId ? nodeIndex.getById(connectedId) : undefined;
  return targetNode && SCALE_WORKLOAD_TYPES.has(targetNode.type || '') ? targetNode : undefined;
};

/**
 * VPA node card: shows the configured update mode and whether it is connected
 * to a workload it can vertically scale.
 */
export const VPANode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const { targetLabel, recommendedCpu, recommendedMemory, sampleCount } = useFlowStore(
    useShallow((state) => {
      const nodeIndex = getNodeGraphIndex(state.nodes);
      const edgeIndex = getEdgeGraphIndex(state.edges);
      const targetWorkload = findConnectedWorkload(nodeIndex, edgeIndex, props.id);
      const targetData = targetWorkload?.data as K8sNodeData | undefined;
      return {
        targetLabel: targetWorkload
          ? String(targetWorkload.data?.label || targetWorkload.id)
          : null,
        recommendedCpu: targetData?.vpaRecommendedCpu || '—',
        recommendedMemory: targetData?.vpaRecommendedMemory || '—',
        sampleCount: targetData?.vpaSampleCount ?? 0,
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

import { memo, useCallback } from 'react';
import { NodeProps, Handle, Position } from '@xyflow/react';
import { ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { NodeMetricRow } from './NodeMetricRow';
import { NodeWarningBanner } from './NodeWarningBanner';

const SCALE_WORKLOAD_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const resolveConnectedNodeId = (
  edge: { source: string; target: string } | undefined,
  nodeId: string
): string | null => {
  if (!edge) return null;
  return edge.source === nodeId ? edge.target : edge.source;
};

/**
 * VPA node card: shows the configured update mode and whether it is connected
 * to a workload it can vertically scale.
 */
export const VPANode = memo((props: NodeProps) => {
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);

  const connectedEdge = edges.find((e) => e.source === props.id || e.target === props.id);
  const connectedId = resolveConnectedNodeId(connectedEdge, props.id);
  const targetNode = connectedId ? nodes.find((n) => n.id === connectedId) : null;
  const targetWorkload = targetNode && SCALE_WORKLOAD_TYPES.has(targetNode.type || '') ? targetNode : null;

  const isValidConnection = useCallback(
    (connection: any) => {
      const target = nodes.find((n: any) => n.id === connection.target);
      return Boolean(target && SCALE_WORKLOAD_TYPES.has(target.type));
    },
    [nodes]
  );

  const updateMode = data.updateMode || 'Off';
  const targetData = targetWorkload?.data as K8sNodeData | undefined;
  const targetLabel = targetWorkload
    ? String(targetWorkload.data?.label || targetWorkload.id)
    : null;

  return (
    <SimpleResourceNode
      {...props}
      title="VPA"
      icon={ArrowsFromAxisVerticalIcon}
      color="emerald"
      hideDefaultHandles
    >
      {!targetWorkload && (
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

      {targetWorkload && (
        <div className="mt-1 pt-1 border-t border-slate-700/30 space-y-1">
          <NodeMetricRow
            label="rec CPU:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-emerald-500 font-bold"
          >
            {targetData?.vpaRecommendedCpu || '—'}
          </NodeMetricRow>
          <NodeMetricRow
            label="rec Mem:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-emerald-500 font-bold"
          >
            {targetData?.vpaRecommendedMemory || '—'}
          </NodeMetricRow>
          <NodeMetricRow
            label="samples:"
            labelClassName={colorMode === 'dark' ? 'text-slate-500' : 'text-slate-400'}
            valueClassName="text-slate-400 font-bold"
          >
            {targetData?.vpaSampleCount ?? 0}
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

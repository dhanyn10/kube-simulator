import { useCallback } from 'react';
import { NodeProps } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { validateResourceLimits } from '@/lib/utils';
import { getEdgeGraphIndex, getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';
import { hasScaleWorkloadNode, isScaleWorkloadType } from '@/domain/k8s/autoscalerWorkloadHelpers';

/**
 * Custom hook providing business logic, QoS validation, and connection validation for ResourceLimitNode.
 */
export const useResourceLimitNode = (props: NodeProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = props.data as unknown as K8sNodeData;
  const hasWorkload = useFlowStore((state) => hasScaleWorkloadNode(getNodeGraphIndex(state.nodes)));
  const isUsed = useFlowStore((state) => {
    const nodeIndex = getNodeGraphIndex(state.nodes);
    const edgeIndex = getEdgeGraphIndex(state.edges);
    return edgeIndex.getByNode(props.id).some((edge) => {
      const otherId = edge.source === props.id ? edge.target : edge.source;
      return isScaleWorkloadType(nodeIndex.getById(otherId)?.type);
    });
  });

  const isValidConnection = useCallback(
    (connection: any) => {
      const nodeIndex = getNodeGraphIndex(useFlowStore.getState().nodes);
      const target = nodeIndex.getById(connection.target);
      if (isScaleWorkloadType(target?.type)) return true;
      const source = connection.source ? nodeIndex.getById(connection.source) : undefined;
      return isScaleWorkloadType(source?.type);
    },
    []
  );

  const resourceValidation = validateResourceLimits(data);

  return {
    data,
    colorMode,
    hasWorkload,
    isUsed,
    isValidConnection,
    isCpuInvalid: resourceValidation.isCpuError,
    isMemoryInvalid: resourceValidation.isMemError,
    hasResourceError: resourceValidation.hasError,
  };
};

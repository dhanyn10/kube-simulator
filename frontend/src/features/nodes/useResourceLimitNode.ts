import { useCallback } from 'react';
import { NodeProps } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { validateResourceLimits } from '@/lib/utils';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

/**
 * Custom hook providing business logic, QoS validation, and connection validation for ResourceLimitNode.
 */
export const useResourceLimitNode = (props: NodeProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = props.data as unknown as K8sNodeData;
  const hasWorkload = useFlowStore((state) => {
    const nodeIndex = getNodeGraphIndex(state.nodes);
    return nodeIndex.hasType('Deployment') || nodeIndex.hasType('Pod');
  });

  const isValidConnection = useCallback(
    (connection: any) => {
      const target = getNodeGraphIndex(useFlowStore.getState().nodes).getById(connection.target);
      return target?.type === 'Deployment' || target?.type === 'Pod';
    },
    []
  );

  const resourceValidation = validateResourceLimits(data);

  return {
    data,
    colorMode,
    hasWorkload,
    isValidConnection,
    isCpuInvalid: resourceValidation.isCpuError,
    isMemoryInvalid: resourceValidation.isMemError,
    hasResourceError: resourceValidation.hasError,
  };
};

import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import { getNodeResourceLimitItem } from '@/lib/resourceLimitItems';

/**
 * Checks whether an HPA warning banner should be rendered above a Deployment card
 * when HPA is connected/attached but container CPU and Memory requests are missing.
 *
 * @param nodeId - Target node ID.
 * @param data - Deployment node data properties.
 * @param edges - Array of active canvas edges.
 * @param nodes - Array of active canvas nodes.
 * @returns Boolean indicating whether the HPA warning banner should be displayed.
 */
export const checkShowHPAWarning = (
  nodeId: string,
  data: K8sNodeData,
  edges: any[],
  nodes: any[],
  savedResourceLimits: K8sResourceLimitItem[] = []
): boolean => {
  const limit = getNodeResourceLimitItem(data, savedResourceLimits);
  const hasRequests = Boolean(
    (limit?.cpuRequest || limit?.cpuLimit) && (limit?.memoryRequest || limit?.memoryLimit)
  );
  if (hasRequests) return false;

  const hasAttachedHpa = Array.isArray(data.hpas) && data.hpas.length > 0;
  const hasConnectedHpa = edges.some(
    (edge) => edge.target === nodeId && nodes.find((node) => node.id === edge.source)?.type === 'HPA'
  );

  return hasAttachedHpa || hasConnectedHpa;
};

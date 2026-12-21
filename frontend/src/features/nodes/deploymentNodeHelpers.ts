import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import { getHpaResourceStatus, getWorkloadHpaConfigs } from '@/features/workload/resourceLimitHelpers';

/**
 * Checks whether an HPA warning banner should be rendered above a Deployment card
 * when HPA is connected/attached but the resource requests its metrics need are missing.
 *
 * @param nodeId - Target node ID.
 * @param data - Deployment node data properties.
 * @param edges - Array of active canvas edges.
 * @param nodes - Array of active canvas nodes.
 * @param savedResourceLimits - Reusable Resource Limit library.
 * @returns Boolean indicating whether the HPA warning banner should be displayed.
 */
export const checkShowHPAWarning = (
  nodeId: string,
  data: K8sNodeData,
  edges: any[],
  nodes: any[],
  savedResourceLimits: K8sResourceLimitItem[] = []
): boolean => {
  const hasAttachedHpa = Array.isArray(data.hpas) && data.hpas.length > 0;
  const hasConnectedHpa = edges.some(
    (edge) => edge.target === nodeId && nodes.find((node) => node.id === edge.source)?.type === 'HPA'
  );

  if (!hasAttachedHpa && !hasConnectedHpa) return false;

  const configs = getWorkloadHpaConfigs(nodeId, data, nodes, edges);
  return !getHpaResourceStatus(data, savedResourceLimits, configs).valid;
};

import { K8sResourceType } from '@/types';
import { VALID_CONNECTIONS, SPECIFIC_RULES } from './connectionMatrix';
import { checkNamespaceIsolation } from './connectionNamespaceRules';

/**
 * Evaluates whether a proposed edge connection between a source node and a target node is valid.
 * Checks the macro-level matrix in `VALID_CONNECTIONS` as well as fine-grained resource rules for
 * Internet, Ingress, and Service components (ClusterIP, NodePort, LoadBalancer), as well as namespace scoping.
 *
 * @param sourceType - The string resource type of the source node (e.g., 'Internet', 'Service', 'Ingress', 'Deployment').
 * @param targetType - The string resource type of the target node (e.g., 'Service', 'Pod', 'PVC').
 * @param sourceData - Optional data object containing configuration properties (e.g. `serviceType`) for the source node.
 * @param targetData - Optional data object containing configuration properties for the target node.
 * @param sourceNamespace - Optional Kubernetes namespace of the source node.
 * @param targetNamespace - Optional Kubernetes namespace of the target node.
 * @returns `null` if the connection is permitted, or a descriptive English error message string explaining why it is rejected.
 */
export const getConnectionError = (
  sourceType: string,
  targetType: string,
  sourceData?: Record<string, any>,
  targetData?: Record<string, any>,
  sourceNamespace?: string,
  targetNamespace?: string
): string | null => {
  const validTargets = VALID_CONNECTIONS[sourceType as K8sResourceType];
  if (!validTargets) return `Source type ${sourceType} is not recognized.`;

  for (const checkRule of SPECIFIC_RULES) {
    const err = checkRule(sourceType, targetType, sourceData, targetData);
    if (err) return err;
  }

  if (!validTargets.includes(targetType as K8sResourceType)) {
    return `${sourceType} cannot be connected to ${targetType}.`;
  }

  const nsError = checkNamespaceIsolation(
    sourceType,
    targetType,
    sourceData,
    targetData,
    sourceNamespace,
    targetNamespace
  );
  if (nsError) return nsError;

  return null;
};

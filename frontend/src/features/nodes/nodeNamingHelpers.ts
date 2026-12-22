import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { sanitizeSlug } from '@/lib/utils';

/**
 * Resolves target resource type, namespace parentId, and exclusion node ID
 * for name validation and duplicate detection across workload pods and standalone resources.
 *
 * @param nodeId Canvas node ID being evaluated
 * @param nodes List of all nodes in store
 * @param targetType Optional override type
 * @param targetParentId Optional override parentId
 * @param excludeNodeId Optional override excludeId
 * @returns Resolved type, parentId, and excludeId
 */
export const resolveTargetInfo = (
  nodeId: string,
  nodes: Node[] | any[],
  targetType?: string,
  targetParentId?: string,
  excludeNodeId?: string
): { type: string; parentId: string | undefined; excludeId: string } => {
  const targetNode = nodes.find((n) => n.id === nodeId);
  if (!targetNode) {
    return {
      type: targetType || '',
      parentId: targetParentId,
      excludeId: excludeNodeId || nodeId,
    };
  }

  const isPod = targetType === 'Pod' || (!targetType && targetNode.type === 'Pod');
  if (isPod && targetNode.parentId) {
    const parent = nodes.find((n) => n.id === targetNode.parentId);
    if (parent && ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(parent.type || '')) {
      return {
        type: parent.type || '',
        parentId: targetParentId ?? parent.parentId,
        excludeId: excludeNodeId || parent.id,
      };
    }
  }

  return {
    type: targetType || targetNode.type || '',
    parentId: targetParentId ?? targetNode.parentId,
    excludeId: excludeNodeId || targetNode.id,
  };
};

/**
 * Checks whether a candidate resource name already exists for the given resource type
 * within the specified Namespace (or cluster-wide for Namespaces).
 *
 * @param candidateName Name to check
 * @param type K8s resource type (Kind)
 * @param parentId Namespace parent ID (or undefined for cluster/root)
 * @param currentNodes Current canvas nodes
 * @param excludeNodeId Node ID to exclude from comparison (e.g. self)
 * @returns boolean indicating if the candidate name is duplicate
 */
export const isDuplicateResourceName = (
  candidateName: string,
  type: string,
  parentId: string | undefined,
  currentNodes: Node[],
  excludeNodeId?: string
): boolean => {
  const sanitized = sanitizeSlug(candidateName);
  if (!sanitized) return false;

  const targetLower = sanitized.toLowerCase();

  return currentNodes.some((n) => {
    if (!n.type) return false;
    if (excludeNodeId && (n.id === excludeNodeId || n.parentId === excludeNodeId)) return false;

    // Namespaces are cluster-scoped, so their names must be globally unique
    if (type === 'Namespace' && n.type === 'Namespace') {
      const data = n.data as K8sNodeData;
      return (data?.label || '').toLowerCase() === targetLower;
    }

    if (n.type !== type) return false;

    const sameNamespace = (n.parentId || undefined) === (parentId || undefined);
    if (!sameNamespace) return false;

    const data = n.data as K8sNodeData;
    const existingName = (data?.baseName || data?.label || '').toLowerCase();
    return existingName === targetLower;
  });
};

import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import { sanitizeSlug } from '@/lib/utils';

/** Live input sanitizer that keeps a trailing dash while the user is still typing. */
export const sanitizeResourceNameDraft = (raw: string): string => {
  let result = '';
  let lastWasDash = false;
  for (const ch of raw.toLowerCase()) {
    const code = ch.codePointAt(0);
    const isAlphaNum = code !== undefined && ((code >= 97 && code <= 122) || (code >= 48 && code <= 57));
    if (isAlphaNum) {
      result += ch;
      lastWasDash = false;
    } else if (!lastWasDash && result.length > 0) {
      result += '-';
      lastWasDash = true;
    }
  }
  return result.slice(0, 63);
};

/**
 * Resolves a resource name to a canonical, sanitized, unique name for its
 * kind + namespace scope. Uses the same sanitization as the manifest exporter.
 */
export const ensureUniqueResourceName = (
  desiredName: string,
  type: string,
  parentId: string | undefined,
  currentNodes: Node[],
  excludeNodeId?: string
): string => {
  const sanitized = sanitizeSlug(desiredName) || `${type.toLowerCase()}`;

  if (!isDuplicateResourceName(sanitized, type, parentId, currentNodes, excludeNodeId)) {
    return sanitized;
  }

  let counter = 1;
  while (counter < 1000) {
    const candidate = sanitizeSlug(`${sanitized}-${counter}`);
    if (!isDuplicateResourceName(candidate, type, parentId, currentNodes, excludeNodeId)) {
      return candidate;
    }
    counter++;
  }

  return sanitizeSlug(`${sanitized}-${Date.now().toString(36)}`);
};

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
  const sanitizedCandidate = sanitizeSlug(candidateName);
  if (!sanitizedCandidate) return false;

  const candidateNode = {
    id: '__candidate_resource__',
    type: 'Resource',
    parentId,
    data: {},
  } as unknown as Node;
  const candidateNamespace = sanitizeSlug(resolveNodeNamespace(candidateNode, currentNodes));

  return currentNodes.some((n) => {
    if (!n.type) return false;
    if (excludeNodeId && (n.id === excludeNodeId || n.parentId === excludeNodeId)) return false;

    const data = n.data as K8sNodeData;
    const existingName = sanitizeSlug(String(data?.baseName || data?.label || ''));
    if (!existingName) return false;

    // Namespaces are cluster-scoped, so their names must be globally unique
    if (type === 'Namespace' && n.type === 'Namespace') {
      return existingName === sanitizedCandidate;
    }

    if (n.type !== type) return false;

    const existingNamespace = sanitizeSlug(resolveNodeNamespace(n, currentNodes));
    if (existingNamespace !== candidateNamespace) return false;

    return existingName === sanitizedCandidate;
  });
};

import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';

/**
 * Safely extracts typed Kubernetes node data from a React Flow node.
 *
 * @param node - The React Flow node instance.
 * @returns The typed `K8sNodeData` object, or an empty object if `node.data` is missing.
 */
export const getNodeData = (node: Node): K8sNodeData => {
  return (node.data as unknown as K8sNodeData) || ({} as K8sNodeData);
};

/**
 * Checks whether a child Kubernetes resource type is allowed to be nested inside a given parent container type.
 *
 * @param parentType - The node type of the parent container (e.g. `'Namespace'`, `'Deployment'`, `'StatefulSet'`).
 * @param childType - The node type of the child resource being dropped or attached.
 * @param _childData - Optional node data payload for the child resource.
 * @returns `true` if the parent-child relationship is permitted, `false` otherwise.
 */
export const isAllowed = (parentType: string, childType: string, _childData?: Record<string, any>): boolean => {
  if (parentType === 'Deployment' || parentType === 'StatefulSet') return childType === 'Pod';
  if (parentType === 'Namespace') {
    return ['Pod', 'Deployment', 'StatefulSet', 'Service', 'Internet', 'Ingress', 'HPA', 'VPA', 'Role'].includes(childType);
  }
  return false;
};

/** Returns the absolute canvas position of a node, including parent offsets. */
export const getAbsPos = (
  nodeId: string,
  currentNodes: Node[],
  draggedNode?: Node,
  nodeMap?: Map<string, Node>
): { x: number; y: number } => {
  let resolvedNode: Node | undefined;
  if (draggedNode?.id === nodeId) {
    resolvedNode = draggedNode;
  } else if (nodeMap) {
    resolvedNode = nodeMap.get(nodeId);
  } else {
    resolvedNode = currentNodes.find((node) => node.id === nodeId);
  }
  if (!resolvedNode?.position) return { x: 0, y: 0 };
  if (!resolvedNode.parentId) return resolvedNode.position;
  const pAbs = getAbsPos(resolvedNode.parentId, currentNodes, draggedNode, nodeMap);
  return { x: resolvedNode.position.x + pAbs.x, y: resolvedNode.position.y + pAbs.y };
};


/** Sorts nodes into a stable parent-before-child order for rendering. */
export const sortNodes = (nodes: Node[]): Node[] => {
  const priority: Record<string, number> = {
    Namespace: 0,
    Deployment: 1,
    StatefulSet: 1,
    ReplicaSet: 1,
    Pod: 2,
    Service: 3,
    Internet: 3,
    Ingress: 3,
    HPA: 3,
    VPA: 3,
  };

  return [...nodes].sort((firstNode, secondNode) => {
    const firstRank = priority[firstNode.type || ''] ?? 5;
    const secondRank = priority[secondNode.type || ''] ?? 5;
    return firstRank - secondRank;
  });
};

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
  let n: Node | undefined;
  if (draggedNode?.id === nodeId) {
    n = draggedNode;
  } else if (nodeMap) {
    n = nodeMap.get(nodeId);
  } else {
    n = currentNodes.find((i) => i.id === nodeId);
  }
  if (!n?.position) return { x: 0, y: 0 };
  if (!n.parentId) return n.position;
  const pAbs = getAbsPos(n.parentId, currentNodes, draggedNode, nodeMap);
  return { x: n.position.x + pAbs.x, y: n.position.y + pAbs.y };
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

  return [...nodes].sort((a, b) => {
    const aPrio = priority[a.type || ''] ?? 5;
    const bPrio = priority[b.type || ''] ?? 5;
    return aPrio - bPrio;
  });
};

import type { Node } from '@xyflow/react';

/**
 * Builds standard edge maps to classify connected edges.
 *
 * @param edges Current canvas edges
 * @returns Object with edgeMap and targetEdgeMap
 */
export const buildEdgeMaps = (edges: any[]) => {
  const edgeMap = new Map<string, any[]>();
  const targetEdgeMap = new Map<string, any[]>();

  for (const edge of edges) {
    const source = String(edge.source);
    const existingSource = edgeMap.get(source) || [];
    existingSource.push(edge);
    edgeMap.set(source, existingSource);

    const target = String(edge.target);
    const existingTarget = targetEdgeMap.get(target) || [];
    existingTarget.push(edge);
    targetEdgeMap.set(target, existingTarget);
  }

  return { edgeMap, targetEdgeMap };
};

/**
 * Classifies nodes into workloads, internet, children, and maps their indices.
 *
 * @param currentNodes Current canvas nodes
 * @returns Categorized node collections and maps
 */
export const classifyNodes = (currentNodes: Node[]) => {
  const workloads: Node[] = [];
  const internetNodes: Node[] = [];
  const nodeMap = new Map<string, Node>();
  const childPodMap = new Map<string, Node[]>();
  const nodeIndexMap = new Map<string, number>();

  for (let i = 0; i < currentNodes.length; i++) {
    const node = currentNodes[i];
    nodeMap.set(node.id, node);
    nodeIndexMap.set(node.id, i);
    if (node.type === 'Deployment' || node.type === 'StatefulSet' || node.type === 'ReplicaSet' || (node.type === 'Pod' && !node.parentId)) {
      workloads.push(node);
    }
    if (node.type === 'Internet') {
      internetNodes.push(node);
    }
    if (node.parentId) {
      const children = childPodMap.get(node.parentId) || [];
      children.push(node);
      childPodMap.set(node.parentId, children);
    }
  }

  return { workloads, internetNodes, nodeMap, childPodMap, nodeIndexMap };
};

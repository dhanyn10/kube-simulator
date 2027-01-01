import {
  getEdgeGraphIndex,
  getNodeGraphIndex,
  type EdgeGraphIndex,
  type GraphNodeLike,
  type NodeGraphIndex,
} from './nodeGraphIndex';

/** Workload types that HPA and VPA can scale. */
export const SCALE_WORKLOAD_TYPES: ReadonlySet<string> = new Set([
  'Deployment',
  'StatefulSet',
  'ReplicaSet',
]);

export const isScaleWorkloadType = (type: string | undefined): boolean =>
  Boolean(type && SCALE_WORKLOAD_TYPES.has(type));

/** True when the graph contains at least one workload that autoscalers can target. */
export const hasScaleWorkloadNode = (nodeIndex: NodeGraphIndex): boolean =>
  nodeIndex.hasType('Deployment') ||
  nodeIndex.hasType('StatefulSet') ||
  nodeIndex.hasType('ReplicaSet');

const resolveOtherEndpoint = (
  edge: { source: string; target: string } | undefined,
  nodeId: string
): string | undefined => {
  if (!edge) return undefined;
  return edge.source === nodeId ? edge.target : edge.source;
};

/**
 * Resolves the first workload connected to an autoscaler node.
 *
 * Edges may be drawn in either direction (autoscaler -> workload or
 * workload -> autoscaler), so lookup uses the node-bucket index rather than
 * source-only edges. Only scaleable workload types are returned.
 */
export const findConnectedScaleWorkload = <T extends GraphNodeLike>(
  nodeIndex: NodeGraphIndex<T>,
  edgeIndex: EdgeGraphIndex,
  nodeId: string
): T | undefined => {
  const connectedEdge = edgeIndex.getFirstByNode(nodeId);
  const connectedId = resolveOtherEndpoint(connectedEdge, nodeId);
  if (connectedId === undefined) return undefined;
  const targetNode = nodeIndex.getById(connectedId);
  return targetNode && isScaleWorkloadType(targetNode.type) ? targetNode : undefined;
};

/**
 * Array-based variant for sidebar/config components that do not already hold
 * graph indexes. Edge lookup still uses the cached edge index.
 */
export const findConnectedScaleWorkloadFromArrays = <T extends GraphNodeLike>(
  nodes: readonly T[],
  edges: readonly { readonly source: string; readonly target: string }[],
  nodeId: string
): T | undefined => {
  const connectedEdge = getEdgeGraphIndex(edges).getFirstByNode(nodeId);
  const connectedId = resolveOtherEndpoint(connectedEdge, nodeId);
  if (connectedId === undefined) return undefined;
  const targetNode = nodes.find((node) => node?.id === connectedId);
  return targetNode && isScaleWorkloadType(targetNode.type) ? targetNode : undefined;
};

/** Connection validator shared by HPA and VPA source handles. */
export const isValidScaleWorkloadConnectionTarget = (
  nodes: readonly GraphNodeLike[],
  targetId: string | null | undefined
): boolean => {
  if (!targetId) return false;
  const target = getNodeGraphIndex(nodes).getById(targetId);
  return Boolean(target && isScaleWorkloadType(target.type));
};

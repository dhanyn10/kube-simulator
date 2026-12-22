import { isWorkloadNodeUnready } from '@/features/simulation/simulationReachability';

/**
 * Helper function to check if a node or its children are not ready.
 * Workload readiness follows the same partial-readiness rule as the engine.
 */
export const checkNodeUnready = (node: any, nodes: any[]): boolean => {
  if (!node) return false;
  if (node.data?.status === 'error') return true;
  return isWorkloadNodeUnready(node, nodes);
};

/**
 * Checks downstream error state recursively along active simulation edges.
 */
export const checkDownstreamErrorState = (
  isSimulating: boolean,
  validationError: any,
  target: string,
  nodes: any[],
  edges: any[],
  activeSimulationEdges: string[]
): boolean => {
  if (!isSimulating || validationError) return false;

  const visited = new Set<string>();
  const queue = [target];

  while (queue.length > 0) {
    const currentId = String(queue.shift()!);
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const node = nodes.find((n: any) => String(n.id) === currentId);
    if (checkNodeUnready(node, nodes)) return true;

    const outgoingEdges = edges.filter((e: any) =>
      String(e.source) === currentId && activeSimulationEdges.some((eid) => String(eid) === String(e.id))
    );

    for (const edge of outgoingEdges) {
      queue.push(String(edge.target));
    }
  }
  return false;
};

/**
 * Finds the first downstream node that is unready.
 */
export const findDownstreamUnreadyNode = (
  targetId: string,
  nodes: any[],
  edges: any[],
  activeSimulationEdges: string[]
): any => {
  const visited = new Set<string>();
  const queue = [targetId];

  while (queue.length > 0) {
    const currentId = String(queue.shift()!);
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const node = nodes.find((n: any) => String(n.id) === currentId);
    if (node && checkNodeUnready(node, nodes)) {
      return node;
    }

    const outgoingEdges = edges.filter((e: any) =>
      String(e.source) === currentId && activeSimulationEdges.some((eid) => String(eid) === String(e.id))
    );

    for (const edge of outgoingEdges) {
      queue.push(String(edge.target));
    }
  }
  return nodes.find((n: any) => String(n.id) === targetId) || null;
};

/**
 * Resolves the target node for log viewing in Kube Console.
 */
export const getTargetLoggableNode = (
  targetId: string,
  isTargetError: boolean,
  nodes: any[],
  edges: any[],
  activeSimulationEdges: string[]
): any => {
  const targetNode = nodes.find((n: any) => String(n.id) === targetId);
  const unreadyNode = isTargetError
    ? findDownstreamUnreadyNode(targetId, nodes, edges, activeSimulationEdges)
    : targetNode;

  if (unreadyNode && ['Pod', 'Deployment', 'ReplicaSet'].includes(unreadyNode.type)) {
    return unreadyNode;
  }
  if (targetNode && ['Pod', 'Deployment', 'ReplicaSet'].includes(targetNode.type)) {
    return targetNode;
  }
  return null;
};

import { Node, Edge } from '@xyflow/react';
import { SimulationContext } from './simulationTypes';
import {
  WORKLOAD_ATTACHMENT_TYPES,
  hasValidIngressBackend,
  isServiceSelectorMatching,
} from './reachabilitySelectorHelpers';

const getChildPodNodes = (node: Node, nodes: Node[]): Node[] =>
  nodes.filter(candidate =>
    candidate.type === 'Pod' &&
    (String(candidate.parentId) === String(node.id) || String(candidate.data?.parentId) === String(node.id))
  );

/**
 * A controller is available while at least one replica Pod is ready. A Service
 * load-balances across ready endpoints and routes around unready ones, so a single
 * unhealthy replica (rolling update, transient restart) is not a total outage.
 */
const isControllerUnready = (node: Node, nodes: Node[]): boolean => {
  const childPods = getChildPodNodes(node, nodes);
  if (childPods.length > 0) {
    return !childPods.some(pod => pod.data?.status === 'ready');
  }
  return node.data?.status !== 'ready';
};

/**
 * Workload-only readiness rule shared by the reachability engine and canvas edge colors.
 * A controller stays available while at least one replica Pod is ready.
 */
export const isWorkloadNodeUnready = (node: Node | undefined, nodes: Node[]): boolean => {
  if (!node) return true;
  if (node.type === 'Deployment' || node.type === 'StatefulSet') {
    return isControllerUnready(node, nodes);
  }
  if (node.type === 'Pod' || node.type === 'ReplicaSet') {
    return node.data?.status !== 'ready';
  }
  return false;
};

const checkNodeUnreadyInternal = (
  node: Node | undefined,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>
): boolean => {
  if (!node) return true;

  if (
    node.type === 'Deployment' ||
    node.type === 'StatefulSet' ||
    node.type === 'Pod' ||
    node.type === 'ReplicaSet'
  ) {
    return isWorkloadNodeUnready(node, nodes);
  }

  if (node.type === 'Service') {
    const matchingWorkloads = nodes.filter(candidateWorkload =>
      WORKLOAD_ATTACHMENT_TYPES.has(candidateWorkload.type || '') &&
      isServiceSelectorMatching(node, candidateWorkload, nodes, edgeMap)
    );
    const hasIngressTarget = nodes.some(candidateNode => candidateNode.type === 'Ingress');
    if (matchingWorkloads.length === 0 && !hasIngressTarget) {
      return true;
    }
  }

  if (node.type === 'Ingress' && !hasValidIngressBackend(node, nodes)) {
    return true;
  }

  return false;
};

/** Minimal graph slice needed to evaluate downstream connection health. */
export interface ReachabilityGraph {
  nodes: Node[];
  edgeMap?: Map<string, Edge[]>;
  nodeMap?: Map<string, Node>;
}

/**
 * Traverses downstream paths starting from target ID to detect unready nodes or edge validation errors.
 */
const hasUnreadyDownstreamPath = (
  startTargetId: string,
  graph: ReachabilityGraph,
  activeEdgesSet: Set<string>
): boolean => {
  const visited = new Set<string>();
  const queue = [startTargetId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const targetNode = graph.nodeMap?.get(currentId) || graph.nodes.find(candidateNode => String(candidateNode.id) === currentId);
    if (checkNodeUnreadyInternal(targetNode, graph.nodes, graph.edgeMap)) {
      return true;
    }

    const downstreamEdges = (graph.edgeMap?.get(currentId) || []).filter(edge =>
      activeEdgesSet.size === 0 || activeEdgesSet.has(String(edge.id))
    );

    for (const downEdge of downstreamEdges) {
      if (downEdge.data?.validationError) return true;
      queue.push(String(downEdge.target));
    }
  }

  return false;
};

/**
 * Single source of truth for Internet connection health, shared by the simulation
 * engine and the configuration UI so the chart dot matches the delivered traffic.
 */
export const isInternetConnectionUnhealthy = (
  internet: Node | undefined,
  graph: ReachabilityGraph,
  activeSimulationEdges?: string[] | Set<string>
): boolean => {
  if (!internet) return true;

  const outgoingEdges = graph.edgeMap?.get(internet.id) || [];
  if (outgoingEdges.length === 0) return true;

  const activeEdgesSet = new Set(activeSimulationEdges || []);

  for (const edge of outgoingEdges) {
    if (edge.data?.validationError) return true;
    if (hasUnreadyDownstreamPath(String(edge.target), graph, activeEdgesSet)) {
      return true;
    }
  }

  return false;
};

/**
 * Checks if outgoing edges from internet node or downstream workload paths have validation errors or unready nodes.
 */
export const isInternetConnectionRed = (internet: Node, ctx: SimulationContext): boolean =>
  isInternetConnectionUnhealthy(internet, ctx, ctx.activeSimulationEdges);

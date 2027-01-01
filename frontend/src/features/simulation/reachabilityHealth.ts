import { Node, Edge } from '@xyflow/react';
import { SimulationContext } from './simulationTypes';
import {
  WORKLOAD_ATTACHMENT_TYPES,
  hasValidIngressBackend,
  isServiceSelectorMatching,
  type SelectorLookup,
} from './reachabilitySelectorHelpers';

interface HealthPreparedGraph extends SelectorLookup {
  readonly nodeMap: ReadonlyMap<string, Node>;
  readonly incomingByTarget: ReadonlyMap<string, Edge[]>;
  readonly childPodsByParent: ReadonlyMap<string, Node[]>;
  readonly workloadCandidates: readonly Node[];
  readonly hasIngress: boolean;
}

const appendToBucket = <T,>(map: Map<string, T[]>, key: string, value: T): void => {
  const bucket = map.get(key);
  if (bucket) bucket.push(value);
  else map.set(key, [value]);
};

const getPodParentKeys = (node: Node): string[] => {
  const primaryParent = node.parentId ? String(node.parentId) : undefined;
  const dataParent = node.data?.parentId ? String(node.data.parentId) : undefined;
  if (!primaryParent) return dataParent ? [dataParent] : [];
  if (dataParent && dataParent !== primaryParent) return [primaryParent, dataParent];
  return [primaryParent];
};

const indexChildPod = (node: Node, childPodsByParent: Map<string, Node[]>): void => {
  if (node.type !== 'Pod') return;
  for (const key of getPodParentKeys(node)) {
    appendToBucket(childPodsByParent, key, node);
  }
};

const indexIncomingEdges = (
  edgeMap: Map<string, Edge[]> | undefined,
  incomingByTarget: Map<string, Edge[]>
): void => {
  if (!edgeMap) return;
  for (const edges of edgeMap.values()) {
    for (const edge of edges) appendToBucket(incomingByTarget, String(edge.target), edge);
  }
};

const buildHealthPrepared = (
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>
): HealthPreparedGraph => {
  const nodeMap = new Map<string, Node>();
  const childPodsByParent = new Map<string, Node[]>();
  const incomingByTarget = new Map<string, Edge[]>();
  const workloadCandidates: Node[] = [];
  let hasIngress = false;

  for (const node of nodes) {
    nodeMap.set(String(node.id), node);
    if (WORKLOAD_ATTACHMENT_TYPES.has(node.type || '')) workloadCandidates.push(node);
    if (node.type === 'Ingress') hasIngress = true;
    indexChildPod(node, childPodsByParent);
  }
  indexIncomingEdges(edgeMap, incomingByTarget);

  return { nodeMap, incomingByTarget, childPodsByParent, workloadCandidates, hasIngress };
};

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
const isControllerUnready = (
  node: Node,
  nodes: Node[],
  prepared?: HealthPreparedGraph
): boolean => {
  const childPods = prepared
    ? (prepared.childPodsByParent.get(String(node.id)) || [])
    : getChildPodNodes(node, nodes);
  if (childPods.length > 0) {
    return !childPods.some(pod => pod.data?.status === 'ready');
  }
  return node.data?.status !== 'ready';
};

const isWorkloadNodeUnreadyInternal = (
  node: Node | undefined,
  nodes: Node[],
  prepared?: HealthPreparedGraph
): boolean => {
  if (!node) return true;
  if (node.type === 'Deployment' || node.type === 'StatefulSet') {
    return isControllerUnready(node, nodes, prepared);
  }
  if (node.type === 'Pod' || node.type === 'ReplicaSet') {
    return node.data?.status !== 'ready';
  }
  return false;
};

/**
 * Workload-only readiness rule shared by the reachability engine and canvas edge colors.
 * A controller stays available while at least one replica Pod is ready.
 */
export const isWorkloadNodeUnready = (node: Node | undefined, nodes: Node[]): boolean =>
  isWorkloadNodeUnreadyInternal(node, nodes);

const checkNodeUnreadyInternal = (
  node: Node | undefined,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>,
  prepared?: HealthPreparedGraph
): boolean => {
  if (!node) return true;

  if (
    node.type === 'Deployment' ||
    node.type === 'StatefulSet' ||
    node.type === 'Pod' ||
    node.type === 'ReplicaSet'
  ) {
    return isWorkloadNodeUnreadyInternal(node, nodes, prepared);
  }

  if (node.type === 'Service') {
    const candidates = prepared ? prepared.workloadCandidates : nodes;
    const matchingWorkloads = candidates.filter(candidateWorkload =>
      WORKLOAD_ATTACHMENT_TYPES.has(candidateWorkload.type || '') &&
      isServiceSelectorMatching(node, candidateWorkload, nodes, edgeMap, prepared)
    );
    const hasIngressTarget = prepared ? prepared.hasIngress : nodes.some(candidateNode => candidateNode.type === 'Ingress');
    if (matchingWorkloads.length === 0 && !hasIngressTarget) {
      return true;
    }
  }

  if (node.type === 'Ingress' && !hasValidIngressBackend(node, nodes, undefined, prepared)) {
    return true;
  }

  return false;
};

/** Minimal graph slice needed to evaluate downstream connection health. */
interface ReachabilityGraph {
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
  activeEdgesSet: Set<string>,
  prepared: HealthPreparedGraph
): boolean => {
  const visited = new Set<string>();
  const queue = [startTargetId];

  let queueIndex = 0;
  while (queueIndex < queue.length) {
    const currentId = queue[queueIndex++];
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const targetNode = graph.nodeMap?.get(currentId)
      || prepared.nodeMap.get(currentId)
      || graph.nodes.find(candidateNode => String(candidateNode.id) === currentId);
    if (checkNodeUnreadyInternal(targetNode, graph.nodes, graph.edgeMap, prepared)) {
      return true;
    }

    for (const downEdge of graph.edgeMap?.get(currentId) || []) {
      if (activeEdgesSet.size > 0 && !activeEdgesSet.has(String(downEdge.id))) continue;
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

  const activeEdgesSet = activeSimulationEdges instanceof Set
    ? activeSimulationEdges
    : new Set(activeSimulationEdges || []);
  const prepared = buildHealthPrepared(graph.nodes, graph.edgeMap);

  for (const edge of outgoingEdges) {
    if (edge.data?.validationError) return true;
    if (hasUnreadyDownstreamPath(String(edge.target), graph, activeEdgesSet, prepared)) {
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

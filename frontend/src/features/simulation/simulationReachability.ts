import { Node, Edge } from '@xyflow/react';
import { SimulationContext } from './simulationTypes';
import { K8sNodeData } from '@/types';
import { getAssignedWorker } from '@/features/simulation/workerNodeHelpers';
import { resolveNodeNamespace } from '@/features/workload/namespaceUtils';
import {
  collectIncomingEdges,
  resolveEffectiveServiceSelector,
  workloadMatchesServiceSelector,
} from '@/features/simulation/serviceSelectorResolver';

const WORKLOAD_ATTACHMENT_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

const buildNodeLookup = (nodes: Node[], extraNodes: Node[] = []): Map<string, Node> => {
  const lookup = new Map<string, Node>();
  for (const node of [...nodes, ...extraNodes]) {
    lookup.set(String(node.id), node);
  }
  return lookup;
};

/**
 * Resolves the Service's effective selector (explicit or derived from its edges)
 * and checks it against a workload. Enforces intra-namespace matching.
 */
export const isServiceSelectorMatching = (
  serviceNode: Node,
  workloadNode: Node,
  nodes?: Node[],
  edgeMap?: Map<string, Edge[]>
): boolean => {
  const allNodes = nodes && nodes.length > 0 ? nodes : [];
  const nodeMap = buildNodeLookup(allNodes, [serviceNode, workloadNode]);
  const selector = resolveEffectiveServiceSelector(
    serviceNode,
    nodeMap,
    edgeMap?.get(serviceNode.id) || [],
    collectIncomingEdges(serviceNode.id, edgeMap)
  );
  if (!selector) return false;

  const serviceNamespace = resolveNodeNamespace(serviceNode, allNodes.length > 0 ? allNodes : [serviceNode]);
  const workloadNamespace = resolveNodeNamespace(workloadNode, allNodes.length > 0 ? allNodes : [workloadNode]);
  if (serviceNamespace !== workloadNamespace) {
    return false;
  }
  return workloadMatchesServiceSelector(workloadNode, nodeMap, selector);
};

/**
 * Checks if a Service has at least one matching workload (Pod or Deployment) on the canvas.
 */
export const hasValidServiceSelectorTarget = (
  serviceNode: Node,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>
): boolean =>
  nodes.some(candidateNode =>
    WORKLOAD_ATTACHMENT_TYPES.has(candidateNode.type || '') &&
    isServiceSelectorMatching(serviceNode, candidateNode, nodes, edgeMap)
  );

const matchesIngressRule = (
  serviceNode: Node,
  ruleServiceName: string,
  ingressNamespace: string,
  nodes: Node[]
): boolean => {
  return (
    serviceNode.type === 'Service' &&
    (serviceNode.data?.serviceType || 'ClusterIP') === 'ClusterIP' &&
    (serviceNode.data?.label === ruleServiceName || serviceNode.data?.selector === ruleServiceName) &&
    resolveNodeNamespace(serviceNode, nodes) === ingressNamespace
  );
};

/**
 * Checks if an Ingress resource points to a valid ClusterIP Service on the canvas within the same namespace.
 */
export const hasValidIngressBackend = (ingressNode: Node, nodes: Node[], edgeMap?: Map<string, Edge[]>): boolean => {
  const ingressNamespace = resolveNodeNamespace(ingressNode, nodes);

  const outgoingEdges = edgeMap?.get(ingressNode.id) || [];
  for (const edge of outgoingEdges) {
    if (edge.data?.validationError) continue;
    const targetService = nodes.find(candidateNode => candidateNode.id === edge.target);
    if (
      targetService?.type === 'Service' &&
      (targetService?.data?.serviceType || 'ClusterIP') === 'ClusterIP' &&
      resolveNodeNamespace(targetService, nodes) === ingressNamespace
    ) {
      return true;
    }
  }
  if (Array.isArray(ingressNode.data?.ingressPaths) && ingressNode.data.ingressPaths.length > 0) {
    const hasValidRule = ingressNode.data.ingressPaths.some((rule: any) =>
      nodes.some(candidateNode => matchesIngressRule(candidateNode, rule.serviceName, ingressNamespace, nodes))
    );
    if (hasValidRule) return true;
  }
  const backendName = ingressNode.data?.backendServiceName || ingressNode.data?.serviceName;
  if (backendName) {
    return nodes.some(candidateNode => matchesIngressRule(candidateNode, String(backendName), ingressNamespace, nodes));
  }
  return false;
};

const isServiceValidForProcessing = (
  currentNode: Node,
  currentId: string,
  nodes: Node[],
  edgeMap: Map<string, Edge[]>
): boolean => {
  if (currentNode.type !== 'Service') return true;

  const hasWorkloadTarget = hasValidServiceSelectorTarget(currentNode, nodes, edgeMap);
  const outgoingEdges = edgeMap.get(currentId) || [];
  const hasIngressTarget = outgoingEdges.some(edge => {
    const targetNode = nodes.find(candidateNode => candidateNode.id === edge.target);
    return targetNode?.type === 'Ingress';
  });

  return hasWorkloadTarget || hasIngressTarget;
};

const isTargetOnEntryNode = (
  node: Node,
  nodes: Node[],
  entryNode: string
): boolean => {
  if (node.type === 'Pod') {
    return getAssignedWorker(node.data, node.id) === entryNode;
  }
  const childPods = nodes.filter(
    childPod =>
      childPod.type === 'Pod' &&
      (String(childPod.parentId) === String(node.id) || String(childPod.data?.parentId) === String(node.id))
  );
  if (childPods.length > 0) {
    return childPods.some(childPod => getAssignedWorker(childPod.data, childPod.id) === entryNode);
  }
  return getAssignedWorker(node.data, node.id) === entryNode;
};

const isLocalPolicyBlocked = (
  currentNode: Node,
  target: Node,
  nodes: Node[]
): boolean => {
  const serviceType = currentNode.data?.serviceType || 'ClusterIP';
  if (serviceType !== 'NodePort' && serviceType !== 'LoadBalancer') return false;
  if (currentNode.data?.externalTrafficPolicy !== 'Local') return false;

  const entryNode = (currentNode.data as K8sNodeData)?.entryNode || 'worker-1';
  return !isTargetOnEntryNode(target, nodes, entryNode);
};

const enqueueDynamicServiceTargets = (
  currentNode: Node,
  nodes: Node[] | undefined,
  queue: string[],
  edgeMap?: Map<string, Edge[]>
) => {
  if (currentNode.type !== 'Service' || !nodes) return;
  const selectorTargets = nodes.filter(candidateNode =>
    WORKLOAD_ATTACHMENT_TYPES.has(candidateNode.type || '') &&
    isServiceSelectorMatching(currentNode, candidateNode, nodes, edgeMap) &&
    !isLocalPolicyBlocked(currentNode, candidateNode, nodes)
  );
  for (const target of selectorTargets) {
    queue.push(String(target.id));
  }
};

const getIngressTargetServiceNames = (currentNode: Node): Set<string> => {
  const targetNames = new Set<string>();
  const backendName = currentNode.data?.backendServiceName || currentNode.data?.serviceName;
  if (typeof backendName === 'string' && backendName) {
    targetNames.add(backendName);
  }
  if (Array.isArray(currentNode.data?.ingressPaths)) {
    for (const rule of currentNode.data.ingressPaths) {
      if (rule?.serviceName) {
        targetNames.add(String(rule.serviceName));
      }
    }
  }
  return targetNames;
};

const enqueueDynamicIngressTargets = (
  currentNode: Node,
  nodes: Node[] | undefined,
  queue: string[]
) => {
  if (currentNode.type !== 'Ingress' || !nodes) return;
  const targetServiceNames = getIngressTargetServiceNames(currentNode);
  if (targetServiceNames.size === 0) return;

  const ingressNamespace = resolveNodeNamespace(currentNode, nodes);

  const backendServices = nodes.filter(candidateService =>
    candidateService.type === 'Service' &&
    (candidateService.data?.serviceType || 'ClusterIP') === 'ClusterIP' &&
    targetServiceNames.has(String(candidateService.data?.label || '')) &&
    resolveNodeNamespace(candidateService, nodes) === ingressNamespace
  );
  for (const service of backendServices) {
    queue.push(String(service.id));
  }
};

const canProcessOutgoingEdges = (
  currentNode: Node,
  currentId: string,
  nodes: Node[],
  edgeMap: Map<string, Edge[]>
): boolean => {
  if (!isServiceValidForProcessing(currentNode, currentId, nodes, edgeMap)) return false;
  if (currentNode.type === 'Ingress' && !hasValidIngressBackend(currentNode, nodes, edgeMap)) {
    return false;
  }
  return true;
};

// A Service reaches workloads through its selector, not merely through a drawn
// edge. Edges to workloads the selector does not select are ignored.
const shouldSkipServiceWorkloadEdge = (
  currentNode: Node | undefined,
  targetNode: Node | undefined,
  nodes: Node[] | undefined,
  edgeMap: Map<string, Edge[]>
): boolean => {
  if (currentNode?.type !== 'Service' || !targetNode) return false;
  if (!WORKLOAD_ATTACHMENT_TYPES.has(targetNode.type || '')) return false;
  return !isServiceSelectorMatching(currentNode, targetNode, nodes, edgeMap);
};

const processOutgoingEdges = (
  currentId: string,
  edgeMap: Map<string, Edge[]>,
  activeEdgesSet: Set<string>,
  queue: string[],
  nodes?: Node[]
) => {
  const currentNode = nodes?.find(candidateNode => candidateNode.id === currentId);

  if (currentNode && nodes && !canProcessOutgoingEdges(currentNode, currentId, nodes, edgeMap)) {
    return;
  }

  for (const edge of edgeMap.get(currentId) ?? []) {
    if (!activeEdgesSet.has(String(edge.id)) || edge.data?.validationError) continue;

    const targetNode = nodes?.find(candidateNode => candidateNode.id === edge.target);
    if (shouldSkipServiceWorkloadEdge(currentNode, targetNode, nodes, edgeMap)) continue;
    queue.push(String(edge.target));
  }

  if (currentNode) {
    enqueueDynamicServiceTargets(currentNode, nodes, queue, edgeMap);
    enqueueDynamicIngressTargets(currentNode, nodes, queue);
  }
};

/**
 * Traverses active non-error edges starting from entry nodes to determine reachable target node IDs.
 */
export const calculateReachability = (
  startNodes: Node[],
  edgeMap: Map<string, Edge[]>,
  activeSimulationEdges: string[] | Set<string>,
  allNodes?: Node[]
): Set<string> => {
  const reachableNodes = new Set<string>();
  const queue = startNodes.map(startNode => startNode.id);
  const activeEdgesSet = activeSimulationEdges instanceof Set
    ? activeSimulationEdges
    : new Set(activeSimulationEdges);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (reachableNodes.has(currentId)) continue;
    reachableNodes.add(currentId);

    processOutgoingEdges(currentId, edgeMap, activeEdgesSet, queue, allNodes);
  }
  return reachableNodes;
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

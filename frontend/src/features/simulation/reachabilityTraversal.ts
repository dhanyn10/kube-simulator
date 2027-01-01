import { Node, Edge } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { getAssignedWorker } from '@/domain/k8s/workerNodeHelpers';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  WORKLOAD_ATTACHMENT_TYPES,
  hasValidIngressBackend,
  hasValidServiceSelectorTarget,
  isServiceSelectorMatching,
  type SelectorLookup,
} from './reachabilitySelectorHelpers';

interface PreparedGraph extends SelectorLookup {
  readonly nodeMap: Map<string, Node>;
  readonly incomingByTarget: Map<string, Edge[]>;
  readonly childPodsByParent: Map<string, Node[]>;
  readonly workloadCandidates: Node[];
  readonly serviceCandidates: Node[];
}

const appendToBucket = <K, T>(map: Map<K, T[]>, key: K, value: T): void => {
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
  edgeMap: Map<string, Edge[]>,
  incomingByTarget: Map<string, Edge[]>
): void => {
  for (const edges of edgeMap.values()) {
    for (const edge of edges) appendToBucket(incomingByTarget, String(edge.target), edge);
  }
};

/** Builds node/edge lookup tables once for the whole reachability traversal. */
const buildPreparedGraph = (nodes: Node[], edgeMap: Map<string, Edge[]>): PreparedGraph => {
  const nodeMap = new Map<string, Node>();
  const incomingByTarget = new Map<string, Edge[]>();
  const childPodsByParent = new Map<string, Node[]>();
  const workloadCandidates: Node[] = [];
  const serviceCandidates: Node[] = [];

  for (const node of nodes) {
    nodeMap.set(String(node.id), node);
    if (WORKLOAD_ATTACHMENT_TYPES.has(node.type || '')) workloadCandidates.push(node);
    if (node.type === 'Service') serviceCandidates.push(node);
    indexChildPod(node, childPodsByParent);
  }
  indexIncomingEdges(edgeMap, incomingByTarget);

  return { nodeMap, incomingByTarget, childPodsByParent, workloadCandidates, serviceCandidates };
};

const isServiceValidForProcessing = (
  currentNode: Node,
  currentId: string,
  nodes: Node[],
  edgeMap: Map<string, Edge[]>,
  prepared?: PreparedGraph
): boolean => {
  if (currentNode.type !== 'Service') return true;

  const hasWorkloadTarget = hasValidServiceSelectorTarget(currentNode, nodes, edgeMap, prepared);
  const outgoingEdges = edgeMap.get(currentId) || [];
  const hasIngressTarget = outgoingEdges.some(edge => {
    const targetNode = prepared
      ? prepared.nodeMap.get(String(edge.target))
      : nodes.find(candidateNode => candidateNode.id === edge.target);
    return targetNode?.type === 'Ingress';
  });

  return hasWorkloadTarget || hasIngressTarget;
};

const isTargetOnEntryNode = (
  node: Node,
  nodes: Node[],
  entryNode: string,
  prepared?: PreparedGraph
): boolean => {
  if (node.type === 'Pod') {
    return getAssignedWorker(node.data, node.id) === entryNode;
  }
  const childPods = prepared
    ? (prepared.childPodsByParent.get(String(node.id)) || [])
    : nodes.filter(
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
  nodes: Node[],
  prepared?: PreparedGraph
): boolean => {
  const serviceType = currentNode.data?.serviceType || 'ClusterIP';
  if (serviceType !== 'NodePort' && serviceType !== 'LoadBalancer') return false;
  if (currentNode.data?.externalTrafficPolicy !== 'Local') return false;

  const entryNode = (currentNode.data as K8sNodeData)?.entryNode || 'worker-1';
  return !isTargetOnEntryNode(target, nodes, entryNode, prepared);
};

const enqueueDynamicServiceTargets = (
  currentNode: Node,
  nodes: Node[] | undefined,
  queue: string[],
  edgeMap?: Map<string, Edge[]>,
  prepared?: PreparedGraph
) => {
  if (currentNode.type !== 'Service' || !nodes) return;
  const candidates = prepared ? prepared.workloadCandidates : nodes;
  const selectorTargets = candidates.filter(candidateNode =>
    WORKLOAD_ATTACHMENT_TYPES.has(candidateNode.type || '') &&
    isServiceSelectorMatching(currentNode, candidateNode, nodes, edgeMap, prepared) &&
    !isLocalPolicyBlocked(currentNode, candidateNode, nodes, prepared)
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
  queue: string[],
  prepared?: PreparedGraph
) => {
  if (currentNode.type !== 'Ingress' || !nodes) return;
  const targetServiceNames = getIngressTargetServiceNames(currentNode);
  if (targetServiceNames.size === 0) return;

  const ingressNamespace = resolveNodeNamespace(currentNode, nodes, prepared?.nodeMap);
  const candidates = prepared ? prepared.serviceCandidates : nodes;

  const backendServices = candidates.filter(candidateService =>
    candidateService.type === 'Service' &&
    (candidateService.data?.serviceType || 'ClusterIP') === 'ClusterIP' &&
    targetServiceNames.has(String(candidateService.data?.label || '')) &&
    resolveNodeNamespace(candidateService, nodes, prepared?.nodeMap) === ingressNamespace
  );
  for (const service of backendServices) {
    queue.push(String(service.id));
  }
};

const canProcessOutgoingEdges = (
  currentNode: Node,
  currentId: string,
  nodes: Node[],
  edgeMap: Map<string, Edge[]>,
  prepared?: PreparedGraph
): boolean => {
  if (!isServiceValidForProcessing(currentNode, currentId, nodes, edgeMap, prepared)) return false;
  if (currentNode.type === 'Ingress' && !hasValidIngressBackend(currentNode, nodes, edgeMap, prepared)) {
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
  edgeMap: Map<string, Edge[]>,
  prepared?: PreparedGraph
): boolean => {
  if (currentNode?.type !== 'Service' || !targetNode) return false;
  if (!WORKLOAD_ATTACHMENT_TYPES.has(targetNode.type || '')) return false;
  return !isServiceSelectorMatching(currentNode, targetNode, nodes, edgeMap, prepared);
};

const processOutgoingEdges = (
  currentId: string,
  edgeMap: Map<string, Edge[]>,
  activeEdgesSet: Set<string>,
  queue: string[],
  nodes?: Node[],
  prepared?: PreparedGraph
) => {
  const currentNode = prepared
    ? prepared.nodeMap.get(currentId)
    : nodes?.find(candidateNode => candidateNode.id === currentId);

  if (currentNode && nodes && !canProcessOutgoingEdges(currentNode, currentId, nodes, edgeMap, prepared)) {
    return;
  }

  for (const edge of edgeMap.get(currentId) ?? []) {
    if (!activeEdgesSet.has(String(edge.id)) || edge.data?.validationError) continue;

    const targetNode = prepared
      ? prepared.nodeMap.get(String(edge.target))
      : nodes?.find(candidateNode => candidateNode.id === edge.target);
    if (shouldSkipServiceWorkloadEdge(currentNode, targetNode, nodes, edgeMap, prepared)) continue;
    queue.push(String(edge.target));
  }

  if (currentNode) {
    enqueueDynamicServiceTargets(currentNode, nodes, queue, edgeMap, prepared);
    enqueueDynamicIngressTargets(currentNode, nodes, queue, prepared);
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
  const prepared = allNodes ? buildPreparedGraph(allNodes, edgeMap) : undefined;

  let queueIndex = 0;
  while (queueIndex < queue.length) {
    const currentId = queue[queueIndex++];
    if (reachableNodes.has(currentId)) continue;
    reachableNodes.add(currentId);

    processOutgoingEdges(currentId, edgeMap, activeEdgesSet, queue, allNodes, prepared);
  }
  return reachableNodes;
};

import { Node, Edge } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { getAssignedWorker } from '@/features/simulation/workerNodeHelpers';
import { resolveNodeNamespace } from '@/features/workload/namespaceUtils';
import {
  WORKLOAD_ATTACHMENT_TYPES,
  hasValidIngressBackend,
  hasValidServiceSelectorTarget,
  isServiceSelectorMatching,
} from './reachabilitySelectorHelpers';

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

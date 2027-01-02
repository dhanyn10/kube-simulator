import { Node, Edge } from '@xyflow/react';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  collectIncomingEdges,
  resolveEffectiveServiceSelector,
} from '@/lib/serviceSelectorResolver';
import { getSelectorIndex, type SelectorIndex } from '@/lib/serviceSelectorIndex';

export const WORKLOAD_ATTACHMENT_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

/** Prebuilt lookups shared across one reachability traversal to avoid rescanning nodes/edges. */
export interface SelectorLookup {
  readonly nodeMap: ReadonlyMap<string, Node>;
  readonly incomingByTarget: ReadonlyMap<string, Edge[]>;
  readonly selectorIndex?: SelectorIndex;
  readonly resolvedServiceSelectors?: Map<string, string>;
}

const buildNodeLookup = (nodes: Node[], extraNodes: Node[] = []): Map<string, Node> => {
  const lookup = new Map<string, Node>();
  for (const node of [...nodes, ...extraNodes]) {
    lookup.set(String(node.id), node);
  }
  return lookup;
};

const resolveSelectorForService = (
  serviceNode: Node,
  nodeMap: ReadonlyMap<string, Node>,
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): string => {
  const serviceId = String(serviceNode.id);
  const cached = lookup?.resolvedServiceSelectors?.get(serviceId);
  if (cached !== undefined) return cached;

  const incomingEdges = lookup
    ? (lookup.incomingByTarget.get(serviceId) || [])
    : collectIncomingEdges(serviceNode.id, edgeMap);
  const selector = resolveEffectiveServiceSelector(
    serviceNode,
    nodeMap,
    edgeMap?.get(serviceNode.id) || [],
    incomingEdges
  );
  lookup?.resolvedServiceSelectors?.set(serviceId, selector);
  return selector;
};

const getLookupNodeMap = (
  nodes: Node[],
  lookup: SelectorLookup | undefined,
  extraNodes: Node[]
): ReadonlyMap<string, Node> => lookup?.nodeMap ?? buildNodeLookup(nodes, extraNodes);

const resolveNodeNamespaceWithIndex = (
  index: SelectorIndex,
  node: Node,
  nodes: Node[],
  nodeMap: ReadonlyMap<string, Node>
): string =>
  index.getNamespace(String(node.id)) ??
  resolveNodeNamespace(node, nodes.length > 0 ? nodes : [node], nodeMap);

const getMatchingWorkloads = (
  serviceNode: Node,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): Node[] => {
  const allNodes = nodes && nodes.length > 0 ? nodes : [];
  const nodeMap = getLookupNodeMap(allNodes, lookup, [serviceNode]);
  const selector = resolveSelectorForService(serviceNode, nodeMap, edgeMap, lookup);
  if (!selector) return [];

  const index = lookup?.selectorIndex ?? getSelectorIndex(undefined, nodeMap);
  const serviceNamespace = resolveNodeNamespaceWithIndex(index, serviceNode, allNodes, nodeMap);
  return index
    .getWorkloadsByLabel(selector)
    .filter((candidate) =>
      resolveNodeNamespaceWithIndex(index, candidate as Node, allNodes, nodeMap) === serviceNamespace
    ) as Node[];
};

/**
 * Resolves the Service's effective selector (explicit or derived from its edges)
 * and checks it against a workload. Enforces intra-namespace matching.
 */
export const isServiceSelectorMatching = (
  serviceNode: Node,
  workloadNode: Node,
  nodes?: Node[],
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): boolean => {
  const allNodes = nodes && nodes.length > 0 ? nodes : [];
  const nodeMap = getLookupNodeMap(allNodes, lookup, [serviceNode, workloadNode]);
  const selector = resolveSelectorForService(serviceNode, nodeMap, edgeMap, lookup);
  if (!selector) return false;

  const index = lookup?.selectorIndex ?? getSelectorIndex(undefined, nodeMap);
  const serviceNamespace = resolveNodeNamespaceWithIndex(index, serviceNode, allNodes, nodeMap);
  const workloadNamespace = resolveNodeNamespaceWithIndex(index, workloadNode, allNodes, nodeMap);
  if (serviceNamespace !== workloadNamespace) return false;
  return index.workloadMatchesSelector(workloadNode, selector);
};

/** Returns all workloads selected by a Service in the same namespace. */
export const getMatchingWorkloadsForService = (
  serviceNode: Node,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): Node[] => getMatchingWorkloads(serviceNode, nodes, edgeMap, lookup);

/**
 * Checks if a Service has at least one matching workload (Pod or Deployment) on the canvas.
 */
export const hasValidServiceSelectorTarget = (
  serviceNode: Node,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): boolean => getMatchingWorkloads(serviceNode, nodes, edgeMap, lookup).length > 0;

const matchesIngressRule = (
  serviceNode: Node,
  ruleServiceName: string,
  ingressNamespace: string,
  nodes: Node[],
  nodeLookup?: ReadonlyMap<string, Node>
): boolean => {
  return (
    serviceNode.type === 'Service' &&
    (serviceNode.data?.serviceType || 'ClusterIP') === 'ClusterIP' &&
    (serviceNode.data?.label === ruleServiceName || serviceNode.data?.selector === ruleServiceName) &&
    resolveNodeNamespace(serviceNode, nodes, nodeLookup) === ingressNamespace
  );
};

/**
 * Checks if an Ingress resource points to a valid ClusterIP Service on the canvas within the same namespace.
 */
export const hasValidIngressBackend = (
  ingressNode: Node,
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): boolean => {
  const ingressNamespace = resolveNodeNamespace(ingressNode, nodes, lookup?.nodeMap);

  const outgoingEdges = edgeMap?.get(ingressNode.id) || [];
  for (const edge of outgoingEdges) {
    if (edge.data?.validationError) continue;
    const targetService = lookup
      ? lookup.nodeMap.get(String(edge.target))
      : nodes.find(candidateNode => candidateNode.id === edge.target);
    if (
      targetService?.type === 'Service' &&
      (targetService?.data?.serviceType || 'ClusterIP') === 'ClusterIP' &&
      resolveNodeNamespace(targetService, nodes, lookup?.nodeMap) === ingressNamespace
    ) {
      return true;
    }
  }
  if (Array.isArray(ingressNode.data?.ingressPaths) && ingressNode.data.ingressPaths.length > 0) {
    const hasValidRule = ingressNode.data.ingressPaths.some((rule: any) =>
      nodes.some(candidateNode => matchesIngressRule(candidateNode, rule.serviceName, ingressNamespace, nodes, lookup?.nodeMap))
    );
    if (hasValidRule) return true;
  }
  const backendName = ingressNode.data?.backendServiceName || ingressNode.data?.serviceName;
  if (backendName) {
    return nodes.some(candidateNode => matchesIngressRule(candidateNode, String(backendName), ingressNamespace, nodes, lookup?.nodeMap));
  }
  return false;
};

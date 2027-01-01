import { Node, Edge } from '@xyflow/react';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  collectIncomingEdges,
  resolveEffectiveServiceSelector,
  workloadMatchesServiceSelector,
} from '@/lib/serviceSelectorResolver';

export const WORKLOAD_ATTACHMENT_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

/** Prebuilt lookups shared across one reachability traversal to avoid rescanning nodes/edges. */
export interface SelectorLookup {
  readonly nodeMap: ReadonlyMap<string, Node>;
  readonly incomingByTarget: ReadonlyMap<string, Edge[]>;
}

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
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): boolean => {
  const allNodes = nodes && nodes.length > 0 ? nodes : [];
  const nodeMap = lookup?.nodeMap ?? buildNodeLookup(allNodes, [serviceNode, workloadNode]);
  const incomingEdges = lookup
    ? (lookup.incomingByTarget.get(String(serviceNode.id)) || [])
    : collectIncomingEdges(serviceNode.id, edgeMap);
  const selector = resolveEffectiveServiceSelector(
    serviceNode,
    nodeMap,
    edgeMap?.get(serviceNode.id) || [],
    incomingEdges
  );
  if (!selector) return false;

  const serviceNamespace = resolveNodeNamespace(serviceNode, allNodes.length > 0 ? allNodes : [serviceNode], lookup?.nodeMap);
  const workloadNamespace = resolveNodeNamespace(workloadNode, allNodes.length > 0 ? allNodes : [workloadNode], lookup?.nodeMap);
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
  edgeMap?: Map<string, Edge[]>,
  lookup?: SelectorLookup
): boolean =>
  nodes.some(candidateNode =>
    WORKLOAD_ATTACHMENT_TYPES.has(candidateNode.type || '') &&
    isServiceSelectorMatching(serviceNode, candidateNode, nodes, edgeMap, lookup)
  );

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

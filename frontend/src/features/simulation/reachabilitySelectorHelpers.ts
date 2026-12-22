import { Node, Edge } from '@xyflow/react';
import { resolveNodeNamespace } from '@/features/workload/namespaceUtils';
import {
  collectIncomingEdges,
  resolveEffectiveServiceSelector,
  workloadMatchesServiceSelector,
} from '@/features/simulation/serviceSelectorResolver';

export const WORKLOAD_ATTACHMENT_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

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

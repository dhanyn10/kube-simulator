/**
 * Shared Service port/targetPort resolution used by both the manifest exporter
 * and the canvas Service card so both always display the same effective values.
 */

import { sanitizeSlug } from '@/lib/utils';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  resolveEffectiveServiceSelector,
  workloadMatchesServiceSelector,
} from '@/lib/serviceSelectorResolver';

/** Default service port used when a node does not provide a valid port. */
export const DEFAULT_SERVICE_PORT = 80;

const MIN_PORT = 1;
const MAX_PORT = 65535;

/** Node types that can be selected by a Service. */
export const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

/** Converts a canvas label into a DNS-safe Kubernetes resource name. */
export const sanitizeName = (label: string): string => {
  if (!label) return '';
  return sanitizeSlug(label);
};

/** Returns true if the value is a valid TCP port between 1 and 65535. */
export const isValidPort = (value: unknown): boolean => {
  const port = Number(value);
  return Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT;
};

/** Normalizes a port to a number, falling back when the value is invalid. */
export const normalizePort = (value: unknown, fallback: number): number =>
  isValidPort(value) ? Number(value) : fallback;

const NODE_PORT_MIN = 30000;
const NODE_PORT_MAX = 32767;

/** Service types accepted by the manifest generator. */
const VALID_SERVICE_TYPES = new Set(['ClusterIP', 'NodePort', 'LoadBalancer']);

/** Service type normalized to one of the Kubernetes-supported values. */
export type NormalizedServiceType = 'ClusterIP' | 'NodePort' | 'LoadBalancer';

/** Normalizes an unknown service type to ClusterIP. */
export const normalizeServiceType = (value: unknown): NormalizedServiceType => {
  const candidate = typeof value === 'string' ? value.trim() : '';
  return VALID_SERVICE_TYPES.has(candidate) ? (candidate as NormalizedServiceType) : 'ClusterIP';
};

/** Returns true for the simulator pseudo service type "Headless". */
export const isHeadlessServiceType = (value: unknown): boolean =>
  typeof value === 'string' && value.trim() === 'Headless';

/** Returns a valid NodePort when the Service is externally accessible and exposes one. */
export const determineServiceNodePort = (nodeData: any): number | undefined => {
  const serviceType = normalizeServiceType(nodeData?.serviceType);
  const isExternallyAccessible = serviceType === 'NodePort' || serviceType === 'LoadBalancer';
  if (!isExternallyAccessible || nodeData?.yamlSettings?.nodePort === false || nodeData?.yamlSettings?.serviceType === false) {
    return undefined;
  }
  const port = Number(nodeData?.nodePort);
  return Number.isInteger(port) && port >= NODE_PORT_MIN && port <= NODE_PORT_MAX ? port : undefined;
};

interface NodeLike {
  id: string;
  type?: string;
  parentId?: string;
  data?: Record<string, any>;
}

interface EdgeLike {
  source: string;
  target: string;
}

type NodeLookup = ReadonlyMap<string, NodeLike>;

/** Matches a node by id, label, or sanitized label against a reference string. */
export const matchesNodeReference = (
  candidate: any,
  reference: string,
  sanitizedReference: string
): boolean =>
  candidate.id === reference ||
  candidate.data?.label === reference ||
  sanitizeName(candidate.data?.label || '') === sanitizedReference;

/** Returns the first edge endpoint whose node type is in the supplied set. */
export const findNodeInEdgesByType = (
  edges: any[],
  nodeMap: NodeLookup,
  endpoint: 'source' | 'target',
  types: Set<string>
): any => {
  for (const edge of edges) {
    const candidate = nodeMap.get(edge[endpoint]);
    if (candidate && types.has(candidate.type || '')) {
      return candidate;
    }
  }
  return null;
};

/** Returns true for StatefulSet nodes and their child pods. */
const isStatefulWorkloadNode = (n: NodeLike | undefined, nodeMap: NodeLookup): boolean => {
  if (!n) return false;
  if (n.type === 'StatefulSet' || n.data?.workloadType === 'StatefulSet') return true;
  if (n.parentId) {
    const parent = nodeMap.get(n.parentId);
    if (parent?.type === 'StatefulSet' || parent?.data?.workloadType === 'StatefulSet') {
      return true;
    }
  }
  return false;
};

/** Checks whether an edge endpoint is a StatefulSet-related node. */
const hasStatefulWorkloadInEdges = (
  edges: EdgeLike[],
  nodeMap: NodeLookup,
  endpoint: 'source' | 'target'
): boolean => edges.some((edge) => isStatefulWorkloadNode(nodeMap.get(String(edge[endpoint])), nodeMap));

/** Checks whether a workload matches a StatefulSet Service selector. */
const matchesStatefulSelector = (
  candidate: NodeLike,
  selector: string,
  sanitizedSelector: string
): boolean =>
  candidate.id === selector ||
  candidate.data?.label === selector ||
  candidate.data?.baseName === selector ||
  sanitizeName(candidate.data?.label || candidate.data?.baseName || '') === sanitizedSelector;

/** Returns true when a Service is connected to or selects a StatefulSet. */
export const isServiceTargetingStatefulSet = (
  node: any,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>,
  targetEdgeMap?: ReadonlyMap<string, EdgeLike[]>
): boolean => {
  if (hasStatefulWorkloadInEdges(sourceEdgeMap.get(node.id) || [], nodeMap, 'target')) {
    return true;
  }
  if (hasStatefulWorkloadInEdges(targetEdgeMap?.get(node.id) || [], nodeMap, 'source')) {
    return true;
  }

  const selector = node.data?.selector;
  if (!selector) return false;

  const sanitizedSelector = sanitizeName(selector);
  return Array.from(nodeMap.values()).some(
    (candidate) =>
      isStatefulWorkloadNode(candidate, nodeMap) &&
      matchesStatefulSelector(candidate, selector, sanitizedSelector)
  );
};

/** Checks whether a Service is an ingress controller or explicitly targets an Ingress. */
export const isServiceTargetingIngress = (
  node: any,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>
): boolean => {
  const serviceType = normalizeServiceType(node.data?.serviceType);
  if (serviceType !== 'LoadBalancer' && serviceType !== 'NodePort') {
    return false;
  }
  if (Array.isArray(node.data?.ingressTargets) && node.data.ingressTargets.length > 0) {
    return true;
  }
  if (node.data?.selector) {
    for (const [, candidate] of nodeMap) {
      if (
        candidate.type === 'Ingress' &&
        (candidate.data?.label === node.data.selector || candidate.id === node.data.selector)
      ) {
        return true;
      }
    }
  }
  const outgoing = sourceEdgeMap.get(String(node.id)) || [];
  for (const edge of outgoing) {
    const target = nodeMap.get(String(edge.target));
    if (target?.type === 'Ingress') {
      return true;
    }
  }
  return false;
};

/** Finds the workload connected to or selected by a Service. */
const findConnectedWorkloadForService = (
  node: NodeLike,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>,
  targetEdgeMap?: ReadonlyMap<string, EdgeLike[]>
): any => {
  const outgoingWorkload = findNodeInEdgesByType(
    sourceEdgeMap.get(node.id) || [],
    nodeMap,
    'target',
    WORKLOAD_TYPES
  );
  if (outgoingWorkload) return outgoingWorkload;

  if (targetEdgeMap) {
    const incomingWorkload = findNodeInEdgesByType(
      targetEdgeMap.get(node.id) || [],
      nodeMap,
      'source',
      WORKLOAD_TYPES
    );
    if (incomingWorkload) return incomingWorkload;
  }

  const selector = node.data?.selector;
  if (!selector) return null;

  const sanitizedSelector = sanitizeName(selector);
  return (
    Array.from(nodeMap.values()).find(
      (candidate) =>
        WORKLOAD_TYPES.has(candidate.type || '') &&
        matchesNodeReference(candidate, selector, sanitizedSelector)
    ) ?? null
  );
};

/** Resolves a workload port from the workload or one of its child pods. */
const resolveWorkloadPort = (workload: any, nodeMap: NodeLookup): number | undefined => {
  if (!workload) return undefined;
  if (workload.data?.port && !Number.isNaN(Number(workload.data.port))) {
    return Number(workload.data.port);
  }
  for (const n of nodeMap.values()) {
    if (n.parentId === workload.id && n.type === 'Pod' && n.data?.port) {
      const p = Number(n.data.port);
      if (!Number.isNaN(p)) return p;
    }
  }
  return undefined;
};

/** Resolves an explicit or workload-derived targetPort for a Service. */
export const resolveServiceTargetPort = (
  node: any,
  servicePort: number,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>,
  targetEdgeMap?: ReadonlyMap<string, EdgeLike[]>
): number | undefined => {
  if (node.data.yamlSettings?.targetPort === false) return undefined;

  if (node.data.targetPort !== undefined && node.data.targetPort !== '') {
    const explicitTargetPort = Number(node.data.targetPort);
    if (isValidPort(explicitTargetPort)) return explicitTargetPort;
  }

  const connectedWorkload = findConnectedWorkloadForService(node, nodeMap, sourceEdgeMap, targetEdgeMap);
  const workloadPort = resolveWorkloadPort(connectedWorkload, nodeMap);
  return workloadPort !== undefined && isValidPort(workloadPort) && workloadPort !== servicePort
    ? workloadPort
    : undefined;
};

const nodeMapCache = new WeakMap<readonly NodeLike[], NodeLookup>();
const edgeMapCache = new WeakMap<
  readonly EdgeLike[],
  { sourceEdgeMap: Map<string, EdgeLike[]>; targetEdgeMap: Map<string, EdgeLike[]> }
>();

const appendEdge = (map: Map<string, EdgeLike[]>, key: string, edge: EdgeLike): void => {
  const list = map.get(key);
  if (list) {
    list.push(edge);
  } else {
    map.set(key, [edge]);
  }
};

const getCachedNodeMap = (nodes: readonly NodeLike[]): NodeLookup => {
  const cached = nodeMapCache.get(nodes);
  if (cached) return cached;

  const nodeMap = new Map<string, NodeLike>();
  for (const node of nodes) {
    if (node) nodeMap.set(String(node.id), node);
  }
  nodeMapCache.set(nodes, nodeMap);
  return nodeMap;
};

const getCachedEdgeMaps = (
  edges: readonly EdgeLike[]
): { sourceEdgeMap: Map<string, EdgeLike[]>; targetEdgeMap: Map<string, EdgeLike[]> } => {
  const cached = edgeMapCache.get(edges);
  if (cached) return cached;

  const sourceEdgeMap = new Map<string, EdgeLike[]>();
  const targetEdgeMap = new Map<string, EdgeLike[]>();
  for (const edge of edges) {
    if (!edge) continue;
    appendEdge(sourceEdgeMap, String(edge.source), edge);
    appendEdge(targetEdgeMap, String(edge.target), edge);
  }
  const maps = { sourceEdgeMap, targetEdgeMap };
  edgeMapCache.set(edges, maps);
  return maps;
};

export interface ServiceCardPorts {
  readonly port: number;
  readonly targetPort: number;
}

/**
 * Resolves the effective port and targetPort shown on a canvas Service card.
 * Mirrors the manifest builder, including Kubernetes' default of targetPort = port.
 */
export const resolveServiceCardPorts = (
  serviceId: string,
  serviceData: any,
  nodes: readonly NodeLike[] = [],
  edges: readonly EdgeLike[] = []
): ServiceCardPorts => {
  const port = normalizePort(serviceData?.port, DEFAULT_SERVICE_PORT);
  if (serviceData?.yamlSettings?.targetPort === false) {
    return { port, targetPort: port };
  }

  if (serviceData?.targetPort !== undefined && serviceData?.targetPort !== '') {
    const explicitTargetPort = Number(serviceData.targetPort);
    if (isValidPort(explicitTargetPort)) {
      return { port, targetPort: explicitTargetPort };
    }
  }

  const nodeList = Array.isArray(nodes) ? nodes : [];
  const edgeList = Array.isArray(edges) ? edges : [];
  const nodeMap = getCachedNodeMap(nodeList);
  const { sourceEdgeMap, targetEdgeMap } = getCachedEdgeMaps(edgeList);
  const serviceNode: NodeLike = { id: String(serviceId), type: 'Service', data: serviceData };
  const resolvedTargetPort = resolveServiceTargetPort(serviceNode, port, nodeMap, sourceEdgeMap, targetEdgeMap);

  return { port, targetPort: resolvedTargetPort ?? port };
};

export type EffectiveServiceType = NormalizedServiceType | 'Headless';

/**
 * Resolves the effective service type shown on a canvas Service card.
 * Mirrors the manifest builder: invalid types normalize to ClusterIP, headless
 * and StatefulSet-targeted ClusterIP services resolve as Headless, and an
 * omitted YAML type defaults to ClusterIP.
 */
export const resolveServiceCardType = (
  serviceId: string,
  serviceData: any,
  nodes: readonly NodeLike[] = [],
  edges: readonly EdgeLike[] = []
): EffectiveServiceType => {
  const normalizedType = normalizeServiceType(serviceData?.serviceType);
  if (isHeadlessServiceType(serviceData?.serviceType)) {
    return 'Headless';
  }

  if (normalizedType === 'ClusterIP') {
    const nodeList = Array.isArray(nodes) ? nodes : [];
    const edgeList = Array.isArray(edges) ? edges : [];
    const nodeMap = getCachedNodeMap(nodeList);
    const { sourceEdgeMap, targetEdgeMap } = getCachedEdgeMaps(edgeList);
    const serviceNode: NodeLike = { id: String(serviceId), type: 'Service', data: serviceData };
    return isServiceTargetingStatefulSet(serviceNode, nodeMap, sourceEdgeMap, targetEdgeMap)
      ? 'Headless'
      : normalizedType;
  }

  return serviceData?.yamlSettings?.serviceType === false ? 'ClusterIP' : normalizedType;
};

const isIngressNode = (node: NodeLike | undefined): node is NodeLike =>
  node?.type === 'Ingress';

const getIngressLabel = (node: NodeLike): string =>
  (typeof node.data?.label === 'string' && node.data.label) || String(node.id);

const ingressNodeMatchesReference = (node: NodeLike, reference: string): boolean =>
  isIngressNode(node) &&
  (node.data?.label === reference || String(node.id) === reference);

export interface ServiceCardSelectorDisplay {
  readonly isSelectorValid: boolean;
  readonly selectorText: string;
  readonly isIngressTarget: boolean;
}

const resolveNodeNamespaceSafe = (
  node: NodeLike,
  nodeList: readonly NodeLike[],
  nodeMap: NodeLookup
): string => resolveNodeNamespace(node as any, nodeList as any, nodeMap as any);

const hasMatchingWorkloadInNamespace = (
  serviceNode: NodeLike,
  selector: string,
  nodeList: readonly NodeLike[],
  nodeMap: NodeLookup
): boolean => {
  const serviceNamespace = resolveNodeNamespaceSafe(serviceNode, nodeList, nodeMap);
  for (const candidate of nodeMap.values()) {
    if (!WORKLOAD_TYPES.has(candidate.type || '')) continue;
    if (resolveNodeNamespaceSafe(candidate, nodeList, nodeMap) !== serviceNamespace) continue;
    if (workloadMatchesServiceSelector(candidate, nodeMap, selector)) return true;
  }
  return false;
};

const resolveWorkloadSelectorDisplay = (
  serviceId: string,
  serviceData: any,
  nodeList: readonly NodeLike[],
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>,
  targetEdgeMap: ReadonlyMap<string, EdgeLike[]>
): ServiceCardSelectorDisplay => {
  const serviceNode: NodeLike = { id: String(serviceId), type: 'Service', data: serviceData };
  const selector = resolveEffectiveServiceSelector(
    serviceNode,
    nodeMap,
    sourceEdgeMap.get(String(serviceId)) || [],
    targetEdgeMap.get(String(serviceId)) || [],
    sanitizeName(serviceData?.label || serviceId)
  );
  if (!selector) {
    return { isSelectorValid: false, selectorText: '---', isIngressTarget: false };
  }

  const isSelectorValid = hasMatchingWorkloadInNamespace(serviceNode, selector, nodeList, nodeMap);
  return {
    isSelectorValid,
    selectorText: isSelectorValid ? selector : '---',
    isIngressTarget: false,
  };
};

const collectIngressNodes = (nodeMap: NodeLookup): NodeLike[] => {
  const ingressNodes: NodeLike[] = [];
  for (const node of nodeMap.values()) {
    if (isIngressNode(node)) ingressNodes.push(node);
  }
  return ingressNodes;
};

const getConfiguredIngressTargets = (serviceData: any): string[] =>
  Array.isArray(serviceData?.ingressTargets)
    ? serviceData.ingressTargets.filter((target: unknown): target is string => typeof target === 'string')
    : [];

const findOutgoingIngressNode = (
  serviceId: string,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>
): NodeLike | undefined => {
  const outgoing = sourceEdgeMap.get(String(serviceId)) || [];
  for (const edge of outgoing) {
    const target = nodeMap.get(String(edge.target));
    if (isIngressNode(target)) return target;
  }
  return undefined;
};

const resolveIngressTargetDisplay = (
  serviceId: string,
  serviceData: any,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>
): ServiceCardSelectorDisplay => {
  const ingressNodes = collectIngressNodes(nodeMap);
  const validTargets = getConfiguredIngressTargets(serviceData).filter((target) =>
    ingressNodes.some((node) => ingressNodeMatchesReference(node, target))
  );
  if (validTargets.length > 0) {
    return { isSelectorValid: true, selectorText: validTargets.join(', '), isIngressTarget: true };
  }

  const selector = serviceData?.selector ? String(serviceData.selector) : '';
  if (selector && ingressNodes.some((node) => ingressNodeMatchesReference(node, selector))) {
    return { isSelectorValid: true, selectorText: selector, isIngressTarget: true };
  }

  const edgeIngress = findOutgoingIngressNode(serviceId, nodeMap, sourceEdgeMap);
  if (edgeIngress) {
    return { isSelectorValid: true, selectorText: getIngressLabel(edgeIngress), isIngressTarget: true };
  }

  return { isSelectorValid: false, selectorText: '---', isIngressTarget: true };
};

/**
 * Resolves the selector/routing-target display shown on a canvas Service card.
 * Ingress-targeting decisions mirror the manifest exporter, while workload
 * matching mirrors the simulation (sanitized effective selector, same namespace).
 */
export const resolveServiceCardSelectorDisplay = (
  serviceId: string,
  serviceData: any,
  nodes: readonly NodeLike[] = [],
  edges: readonly EdgeLike[] = []
): ServiceCardSelectorDisplay => {
  const nodeList = Array.isArray(nodes) ? nodes : [];
  const edgeList = Array.isArray(edges) ? edges : [];
  const nodeMap = getCachedNodeMap(nodeList);
  const { sourceEdgeMap, targetEdgeMap } = getCachedEdgeMaps(edgeList);
  const serviceNode: NodeLike = { id: String(serviceId), type: 'Service', data: serviceData };

  if (isServiceTargetingIngress(serviceNode, nodeMap, sourceEdgeMap)) {
    return resolveIngressTargetDisplay(serviceId, serviceData, nodeMap, sourceEdgeMap);
  }
  return resolveWorkloadSelectorDisplay(
    serviceId,
    serviceData,
    nodeList,
    nodeMap,
    sourceEdgeMap,
    targetEdgeMap
  );
};

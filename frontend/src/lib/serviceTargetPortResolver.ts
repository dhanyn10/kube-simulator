/**
 * Shared Service port/targetPort resolution used by both the manifest exporter
 * and the canvas Service card so both always display the same effective values.
 */

import { sanitizeSlug } from '@/lib/utils';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  collectWorkloadSelectorLabels,
  resolveEffectiveServiceSelector,
} from '@/lib/serviceSelectorResolver';

/** Default service port used when a node does not provide a valid port. */
export const DEFAULT_SERVICE_PORT = 80;

const MIN_PORT = 1;
const MAX_PORT = 65535;

/** Node types that can be selected by a Service. */
export const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

/** Workload kinds that own a pod template and can be scaled by HPA/VPA. */
export type EffectiveWorkloadKind = 'Deployment' | 'StatefulSet' | 'ReplicaSet';

const CONTROLLER_WORKLOAD_KINDS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/**
 * Resolves the workload kind shown by the UI selector (`data.workloadType`)
 * over the node's original React Flow type. When the UI's "Include in YAML"
 * toggle for workloadType is off, the original node type wins. Pods remain
 * bare unless their data explicitly marks them as a StatefulSet/ReplicaSet template.
 */
export const resolveEffectiveWorkloadKind = (node: any): EffectiveWorkloadKind | null => {
  if (!node) return null;
  const declared = node.data?.yamlSettings?.workloadType === false ? undefined : node.data?.workloadType;
  if (node.type === 'Pod') {
    return declared === 'StatefulSet' || declared === 'ReplicaSet' ? declared : null;
  }
  if (CONTROLLER_WORKLOAD_KINDS.has(declared)) return declared as EffectiveWorkloadKind;
  if (CONTROLLER_WORKLOAD_KINDS.has(node.type)) return node.type as EffectiveWorkloadKind;
  return null;
};

/** True only for controller workload nodes (Deployment, StatefulSet, ReplicaSet). */
export const isControllerWorkloadNode = (node: any): boolean =>
  node?.type !== 'Pod' && resolveEffectiveWorkloadKind(node) !== null;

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
  if (resolveEffectiveWorkloadKind(n) === 'StatefulSet') return true;
  if (n.parentId) {
    const parent = nodeMap.get(n.parentId);
    if (resolveEffectiveWorkloadKind(parent) === 'StatefulSet') return true;
  }
  return false;
};

const isIngressNode = (node: NodeLike | undefined): node is NodeLike =>
  node?.type === 'Ingress';

const getIngressLabel = (node: NodeLike): string =>
  (typeof node.data?.label === 'string' && node.data.label) || String(node.id);

interface OrderedWorkload {
  readonly node: NodeLike;
  readonly order: number;
}

interface ServiceGraphIndex {
  readonly namespaces: Map<string, string>;
  readonly ingressNodes: NodeLike[];
  readonly ingressReferences: Set<string>;
  readonly workloadNodesBySanitizedLabel: Map<string, NodeLike[]>;
  readonly workloadByRawReference: Map<string, OrderedWorkload>;
  readonly workloadBySanitizedLabel: Map<string, OrderedWorkload>;
  readonly statefulNodeIds: Set<string>;
  readonly statefulRawReferences: Set<string>;
  readonly statefulSanitizedLabels: Set<string>;
  readonly childPodPortByParent: Map<string, number>;
}

const appendNodeToBucket = (map: Map<string, NodeLike[]>, key: string, node: NodeLike): void => {
  const bucket = map.get(key);
  if (bucket) {
    bucket.push(node);
  } else {
    map.set(key, [node]);
  }
};

const addIngressToIndex = (index: ServiceGraphIndex, node: NodeLike): void => {
  index.ingressNodes.push(node);
  index.ingressReferences.add(String(node.id));
  if (typeof node.data?.label === 'string' && node.data.label) {
    index.ingressReferences.add(node.data.label);
  }
};

const setEarliestWorkload = (
  map: Map<string, OrderedWorkload>,
  key: string,
  node: NodeLike,
  order: number
): void => {
  if (map.has(key)) return;
  map.set(key, { node, order });
};

const addWorkloadToIndex = (
  index: ServiceGraphIndex,
  node: NodeLike,
  nodeMap: NodeLookup,
  order: number
): void => {
  for (const label of collectWorkloadSelectorLabels(node, nodeMap)) {
    appendNodeToBucket(index.workloadNodesBySanitizedLabel, label, node);
  }

  setEarliestWorkload(index.workloadByRawReference, String(node.id), node, order);
  const rawLabel = typeof node.data?.label === 'string' ? node.data.label : '';
  if (rawLabel) setEarliestWorkload(index.workloadByRawReference, rawLabel, node, order);
  setEarliestWorkload(index.workloadBySanitizedLabel, sanitizeName(rawLabel), node, order);
};

const addStatefulToIndex = (index: ServiceGraphIndex, node: NodeLike): void => {
  const nodeId = String(node.id);
  index.statefulNodeIds.add(nodeId);
  index.statefulRawReferences.add(nodeId);

  const label = typeof node.data?.label === 'string' ? node.data.label : '';
  const baseName = typeof node.data?.baseName === 'string' ? node.data.baseName : '';
  if (label) index.statefulRawReferences.add(label);
  if (baseName) index.statefulRawReferences.add(baseName);

  index.statefulSanitizedLabels.add(sanitizeName(label || baseName));
};

const addChildPodPortToIndex = (index: ServiceGraphIndex, node: NodeLike): void => {
  if (node.type !== 'Pod' || !node.parentId || !node.data?.port) return;
  const port = Number(node.data.port);
  const parentKey = String(node.parentId);
  if (!Number.isNaN(port) && !index.childPodPortByParent.has(parentKey)) {
    index.childPodPortByParent.set(parentKey, port);
  }
};

const indexNodeIntoServiceGraph = (
  index: ServiceGraphIndex,
  node: NodeLike,
  nodeMap: NodeLookup,
  order: number
): void => {
  index.namespaces.set(String(node.id), resolveNodeNamespace(node as any, [], nodeMap as any));
  if (isIngressNode(node)) addIngressToIndex(index, node);
  if (WORKLOAD_TYPES.has(node.type || '')) addWorkloadToIndex(index, node, nodeMap, order);
  if (isStatefulWorkloadNode(node, nodeMap)) addStatefulToIndex(index, node);
  addChildPodPortToIndex(index, node);
};

const buildServiceGraphIndex = (nodeMap: NodeLookup): ServiceGraphIndex => {
  const index: ServiceGraphIndex = {
    namespaces: new Map(),
    ingressNodes: [],
    ingressReferences: new Set(),
    workloadNodesBySanitizedLabel: new Map(),
    workloadByRawReference: new Map(),
    workloadBySanitizedLabel: new Map(),
    statefulNodeIds: new Set(),
    statefulRawReferences: new Set(),
    statefulSanitizedLabels: new Set(),
    childPodPortByParent: new Map(),
  };
  let order = 0;
  for (const node of nodeMap.values()) {
    indexNodeIntoServiceGraph(index, node, nodeMap, order);
    order++;
  }
  return index;
};

const serviceGraphIndexCache = new WeakMap<NodeLookup, ServiceGraphIndex>();

const getServiceGraphIndex = (nodeMap: NodeLookup): ServiceGraphIndex => {
  const cached = serviceGraphIndexCache.get(nodeMap);
  if (cached) return cached;
  const built = buildServiceGraphIndex(nodeMap);
  serviceGraphIndexCache.set(nodeMap, built);
  return built;
};

/** Returns true when a Service is connected to or selects a StatefulSet. */
export const isServiceTargetingStatefulSet = (
  node: any,
  nodeMap: NodeLookup,
  sourceEdgeMap: ReadonlyMap<string, EdgeLike[]>,
  targetEdgeMap?: ReadonlyMap<string, EdgeLike[]>
): boolean => {
  const index = getServiceGraphIndex(nodeMap);
  const outgoing = sourceEdgeMap.get(String(node.id)) || [];
  if (outgoing.some((edge) => index.statefulNodeIds.has(String(edge.target)))) return true;

  const incoming = targetEdgeMap?.get(String(node.id)) || [];
  if (incoming.some((edge) => index.statefulNodeIds.has(String(edge.source)))) return true;

  const selector = node.data?.selector;
  if (!selector) return false;
  return (
    index.statefulRawReferences.has(selector) ||
    index.statefulSanitizedLabels.has(sanitizeName(selector))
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
  const index = getServiceGraphIndex(nodeMap);
  if (node.data?.selector && index.ingressReferences.has(node.data.selector)) {
    return true;
  }
  const outgoing = sourceEdgeMap.get(String(node.id)) || [];
  for (const edge of outgoing) {
    const target = nodeMap.get(String(edge.target));
    if (isIngressNode(target)) {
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

  const index = getServiceGraphIndex(nodeMap);
  const rawMatch = index.workloadByRawReference.get(selector);
  const sanitizedMatch = index.workloadBySanitizedLabel.get(sanitizeName(selector));
  if (!rawMatch) return sanitizedMatch?.node ?? null;
  if (!sanitizedMatch) return rawMatch.node;
  return rawMatch.order <= sanitizedMatch.order ? rawMatch.node : sanitizedMatch.node;
};

/** Resolves a workload port from the workload or one of its child pods. */
const resolveWorkloadPort = (workload: any, nodeMap: NodeLookup): number | undefined => {
  if (!workload) return undefined;
  if (workload.data?.port && !Number.isNaN(Number(workload.data.port))) {
    return Number(workload.data.port);
  }
  return getServiceGraphIndex(nodeMap).childPodPortByParent.get(String(workload.id));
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

const MAX_STRUCTURE_CACHE_ENTRIES = 8;

const setBoundedStructureCache = <T>(cache: Map<string, T>, key: string, value: T): void => {
  if (!cache.has(key) && cache.size >= MAX_STRUCTURE_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
};

const nodeStructureKeyCache = new WeakMap<readonly NodeLike[], string>();

const asStringField = (value: unknown): string => (typeof value === 'string' ? value : '');

const asKeyField = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
};

const buildYamlSettingsKey = (yaml: any): string =>
  `${yaml?.serviceType === false ? 0 : 1}${yaml?.targetPort === false ? 0 : 1}${yaml?.nodePort === false ? 0 : 1}`;

const buildIngressTargetsKey = (value: unknown): string => {
  if (!Array.isArray(value)) return '';
  return value
    .filter((target): target is string => typeof target === 'string')
    .join(',');
};

const buildNodeStructureLine = (node: NodeLike | undefined): string => {
  if (!node) return '';
  const data = node.data || {};
  return [
    String(node.id),
    asStringField(node.type),
    asStringField(node.parentId),
    asStringField(data.parentId),
    asStringField(data.label),
    asStringField(data.baseName),
    asStringField(data.name),
    asStringField(data.namespace),
    asStringField(data.labels?.app),
    asKeyField(data.port),
    asKeyField(data.targetPort),
    asKeyField(data.nodePort),
    asStringField(data.serviceType),
    asKeyField(data.selector),
    buildIngressTargetsKey(data.ingressTargets),
    asStringField(data.workloadType),
    asStringField(data.clusterIP),
    buildYamlSettingsKey(data.yamlSettings),
  ].join('\u001f');
};

const buildNodeStructureKey = (nodes: readonly NodeLike[]): string =>
  nodes.map((node) => buildNodeStructureLine(node)).join('\u001e');

const getNodeStructureKey = (nodes: readonly NodeLike[]): string => {
  const cached = nodeStructureKeyCache.get(nodes);
  if (cached !== undefined) return cached;
  const key = buildNodeStructureKey(nodes);
  nodeStructureKeyCache.set(nodes, key);
  return key;
};

const edgeStructureKeyCache = new WeakMap<readonly EdgeLike[], string>();

const getEdgeStructureKey = (edges: readonly EdgeLike[]): string => {
  const cached = edgeStructureKeyCache.get(edges);
  if (cached !== undefined) return cached;
  const key = edges
    .map((edge) => (edge ? `${String(edge.source)}\u001f${String(edge.target)}` : ''))
    .join('\u001e');
  edgeStructureKeyCache.set(edges, key);
  return key;
};

interface CachedEdgeMaps {
  readonly sourceEdgeMap: Map<string, EdgeLike[]>;
  readonly targetEdgeMap: Map<string, EdgeLike[]>;
}

const nodeMapCache = new WeakMap<readonly NodeLike[], NodeLookup>();
const structuralNodeMapCache = new Map<string, NodeLookup>();
const edgeMapCache = new WeakMap<readonly EdgeLike[], CachedEdgeMaps>();
const structuralEdgeMapCache = new Map<string, CachedEdgeMaps>();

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

  const structureKey = getNodeStructureKey(nodes);
  const structural = structuralNodeMapCache.get(structureKey);
  if (structural) {
    nodeMapCache.set(nodes, structural);
    return structural;
  }

  const nodeMap = new Map<string, NodeLike>();
  for (const node of nodes) {
    if (node) nodeMap.set(String(node.id), node);
  }
  setBoundedStructureCache(structuralNodeMapCache, structureKey, nodeMap);
  nodeMapCache.set(nodes, nodeMap);
  return nodeMap;
};

const getCachedEdgeMaps = (edges: readonly EdgeLike[]): CachedEdgeMaps => {
  const cached = edgeMapCache.get(edges);
  if (cached) return cached;

  const structureKey = getEdgeStructureKey(edges);
  const structural = structuralEdgeMapCache.get(structureKey);
  if (structural) {
    edgeMapCache.set(edges, structural);
    return structural;
  }

  const sourceEdgeMap = new Map<string, EdgeLike[]>();
  const targetEdgeMap = new Map<string, EdgeLike[]>();
  for (const edge of edges) {
    if (!edge) continue;
    appendEdge(sourceEdgeMap, String(edge.source), edge);
    appendEdge(targetEdgeMap, String(edge.target), edge);
  }
  const maps: CachedEdgeMaps = { sourceEdgeMap, targetEdgeMap };
  setBoundedStructureCache(structuralEdgeMapCache, structureKey, maps);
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
  const index = getServiceGraphIndex(nodeMap);
  const serviceNamespace =
    index.namespaces.get(String(serviceNode.id)) ??
    resolveNodeNamespaceSafe(serviceNode, nodeList, nodeMap);
  const candidates = index.workloadNodesBySanitizedLabel.get(selector) || [];
  return candidates.some((candidate) => {
    const candidateNamespace =
      index.namespaces.get(String(candidate.id)) ??
      resolveNodeNamespaceSafe(candidate, nodeList, nodeMap);
    return candidateNamespace === serviceNamespace;
  });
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
  const index = getServiceGraphIndex(nodeMap);
  const validTargets = getConfiguredIngressTargets(serviceData).filter((target) =>
    index.ingressReferences.has(target)
  );
  if (validTargets.length > 0) {
    return { isSelectorValid: true, selectorText: validTargets.join(', '), isIngressTarget: true };
  }

  const selector = serviceData?.selector ? String(serviceData.selector) : '';
  if (selector && index.ingressReferences.has(selector)) {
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

export interface ServiceCardDisplay extends ServiceCardSelectorDisplay, ServiceCardPorts {
  readonly serviceType: EffectiveServiceType;
}

interface CachedServiceCardDisplay {
  readonly data: any;
  readonly display: ServiceCardDisplay;
}

const EMPTY_NODE_LIST: readonly NodeLike[] = [];
const EMPTY_EDGE_LIST: readonly EdgeLike[] = [];

const serviceCardDisplayMapCache = new WeakMap<
  readonly NodeLike[],
  WeakMap<readonly EdgeLike[], Map<string, CachedServiceCardDisplay>>
>();
const structuralDisplayMapCache = new Map<string, Map<string, CachedServiceCardDisplay>>();

const getRefDisplayMap = (
  nodeList: readonly NodeLike[],
  edgeList: readonly EdgeLike[]
): Map<string, CachedServiceCardDisplay> | undefined => serviceCardDisplayMapCache.get(nodeList)?.get(edgeList);

const setRefDisplayMap = (
  nodeList: readonly NodeLike[],
  edgeList: readonly EdgeLike[],
  displayMap: Map<string, CachedServiceCardDisplay>
): void => {
  let byEdges = serviceCardDisplayMapCache.get(nodeList);
  if (!byEdges) {
    byEdges = new WeakMap();
    serviceCardDisplayMapCache.set(nodeList, byEdges);
  }
  byEdges.set(edgeList, displayMap);
};

const buildServiceCardDisplay = (
  serviceId: string,
  serviceData: any,
  nodeList: readonly NodeLike[],
  edgeList: readonly EdgeLike[]
): ServiceCardDisplay => ({
  ...resolveServiceCardSelectorDisplay(serviceId, serviceData, nodeList, edgeList),
  ...resolveServiceCardPorts(serviceId, serviceData, nodeList, edgeList),
  serviceType: resolveServiceCardType(serviceId, serviceData, nodeList, edgeList),
});

const buildServiceCardDisplayMap = (
  nodeList: readonly NodeLike[],
  edgeList: readonly EdgeLike[]
): Map<string, CachedServiceCardDisplay> => {
  const map = new Map<string, CachedServiceCardDisplay>();
  for (const node of nodeList) {
    if (node?.type !== 'Service') continue;
    const serviceId = String(node.id);
    map.set(serviceId, {
      data: node.data,
      display: buildServiceCardDisplay(serviceId, node.data, nodeList, edgeList),
    });
  }
  return map;
};

const getServiceCardDisplayMap = (
  nodeList: readonly NodeLike[],
  edgeList: readonly EdgeLike[]
): Map<string, CachedServiceCardDisplay> => {
  const refCached = getRefDisplayMap(nodeList, edgeList);
  if (refCached) return refCached;

  const structureKey = `${getNodeStructureKey(nodeList)}\u001d${getEdgeStructureKey(edgeList)}`;
  const structural = structuralDisplayMapCache.get(structureKey);
  if (structural) {
    setRefDisplayMap(nodeList, edgeList, structural);
    return structural;
  }

  const built = buildServiceCardDisplayMap(nodeList, edgeList);
  setBoundedStructureCache(structuralDisplayMapCache, structureKey, built);
  setRefDisplayMap(nodeList, edgeList, built);
  return built;
};

/**
 * Returns all Service card display values from a per-(nodes, edges) map,
 * computed once per graph revision. Falls back to a direct calculation when
 * the Service node is not present in the nodes array.
 */
export const resolveServiceCardDisplay = (
  serviceId: string,
  serviceData: any,
  nodes: readonly NodeLike[] = [],
  edges: readonly EdgeLike[] = []
): ServiceCardDisplay => {
  const nodeList = Array.isArray(nodes) ? nodes : EMPTY_NODE_LIST;
  const edgeList = Array.isArray(edges) ? edges : EMPTY_EDGE_LIST;
  const cached = getServiceCardDisplayMap(nodeList, edgeList).get(String(serviceId));
  if (cached && cached.data === serviceData) return cached.display;
  return buildServiceCardDisplay(String(serviceId), serviceData, nodeList, edgeList);
};

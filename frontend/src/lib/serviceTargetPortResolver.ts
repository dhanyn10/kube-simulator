/**
 * Shared Service port/targetPort resolution used by both the manifest exporter
 * and the canvas Service card so both always display the same effective values.
 */

import { sanitizeSlug } from '@/lib/utils';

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

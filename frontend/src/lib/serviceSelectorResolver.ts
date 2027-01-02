/**
 * Single source of truth for resolving a Service selector.
 *
 * The manifest exporter and the traffic simulator must agree on which workloads a
 * Service routes to. Canvas connections are the source of truth: when a workload is
 * connected the selector follows that connection, then an explicit selector (legacy
 * projects), and finally the Service name.
 */

import { sanitizeSlug } from '@/lib/utils';

const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);
const CONTROLLER_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

type NodeLike = {
  id: string;
  type?: string;
  parentId?: string;
  data?: Record<string, any>;
};

type EdgeLike = {
  id?: string;
  source: string;
  target: string;
};

type NodeLookup = ReadonlyMap<string, NodeLike>;

const sanitize = (value: unknown): string =>
  typeof value === 'string' ? sanitizeSlug(value) : '';

const resolveNodeSelectorLabel = (node: NodeLike | undefined): string | null => {
  if (!node) return null;
  return (
    sanitize(node.data?.label) ||
    sanitize(node.data?.baseName) ||
    sanitize(node.data?.name) ||
    sanitize(node.id) ||
    null
  );
};

/** Resolves the app label a workload (or its controller) exposes to a selector. */
export const resolveWorkloadSelectorLabel = (
  target: NodeLike | undefined,
  nodeMap: NodeLookup
): string | null => {
  if (!target) return null;

  const parentId = target.parentId || target.data?.parentId;
  if (target.type === 'Pod' && parentId) {
    const parent = nodeMap.get(parentId);
    if (parent && CONTROLLER_TYPES.has(parent.type || '')) {
      return resolveNodeSelectorLabel(parent);
    }
  }

  if (WORKLOAD_TYPES.has(target.type || '') && target.data?.label) {
    return resolveNodeSelectorLabel(target);
  }
  return null;
};

/** Collects every label a workload can be selected by, including its controller's. */
export const collectWorkloadSelectorLabels = (
  workload: NodeLike,
  nodeMap: NodeLookup
): Set<string> => {
  const labels = new Set<string>();
  const add = (value: unknown) => {
    const sanitized = sanitize(value);
    if (sanitized) labels.add(sanitized);
  };

  add(workload.data?.label);
  add(workload.data?.baseName);
  add(workload.data?.labels?.app);

  if (workload.type === 'Pod' && (workload.parentId || workload.data?.parentId)) {
    const parent = nodeMap.get(workload.parentId || workload.data?.parentId);
    if (parent && CONTROLLER_TYPES.has(parent.type || '')) {
      add(parent.data?.label);
      add(parent.data?.baseName);
      add(parent.data?.labels?.app);
    }
  }

  return labels;
};

/** Resolves the effective selector exactly like the manifest exporter does. */
export const resolveEffectiveServiceSelector = (
  serviceNode: NodeLike,
  nodeMap: NodeLookup,
  outgoingEdges: EdgeLike[],
  incomingEdges: EdgeLike[] = [],
  fallbackName?: string
): string => {
  for (const edge of outgoingEdges) {
    const resolved = resolveWorkloadSelectorLabel(nodeMap.get(edge.target), nodeMap);
    if (resolved) return resolved;
  }
  for (const edge of incomingEdges) {
    const resolved = resolveWorkloadSelectorLabel(nodeMap.get(edge.source), nodeMap);
    if (resolved) return resolved;
  }

  const explicit = sanitize(serviceNode.data?.selector);
  if (explicit) return explicit;

  return sanitize(fallbackName ?? serviceNode.data?.label ?? serviceNode.id);
};

/** Describes the Service and workload joined by a newly drawn connection. */
interface ServiceWorkloadAttachment {
  serviceId: string;
  workloadId: string;
  /** Sanitized selector label the workload resolves to (controller-aware). */
  label: string;
}

/**
 * Resolves which side of an edge is a Service and which side is a workload.
 * Returns null for any other connection pair (Ingress, PVC, Internet, ...).
 */
export const resolveServiceWorkloadAttachment = (
  edge: EdgeLike,
  nodeMap: NodeLookup
): ServiceWorkloadAttachment | null => {
  const source = nodeMap.get(edge.source);
  const target = nodeMap.get(edge.target);
  if (!source || !target) return null;

  const build = (service: NodeLike, workload: NodeLike): ServiceWorkloadAttachment | null => {
    if (!WORKLOAD_TYPES.has(workload.type || '')) return null;
    const label = resolveWorkloadSelectorLabel(workload, nodeMap);
    if (!label) return null;
    return { serviceId: service.id, workloadId: workload.id, label };
  };

  if (source.type === 'Service' && target.type !== 'Service') {
    return build(source, target);
  }
  if (target.type === 'Service' && source.type !== 'Service') {
    return build(target, source);
  }
  return null;
};

/**
 * Drops Service connections to workloads whose label does not match the newly
 * attached workload. A Service selector can only carry one app label, so keeping
 * mismatched edges would leave the canvas pointing at workloads the exported
 * YAML never selects.
 */
export const pruneConflictingServiceWorkloadEdges = <T extends EdgeLike>(
  serviceId: string,
  selectorLabel: string,
  nodeMap: NodeLookup,
  edges: T[]
): T[] =>
  edges.filter((edge) => {
    if (edge.source !== serviceId && edge.target !== serviceId) return true;

    const otherId = edge.source === serviceId ? edge.target : edge.source;
    const other = nodeMap.get(otherId);
    if (!other || !WORKLOAD_TYPES.has(other.type || '')) return true;

    const label = resolveWorkloadSelectorLabel(other, nodeMap);
    // Keep workloads with unresolved labels; they are not selectable targets yet.
    return label === null || label === selectorLabel;
  });

/** Returns true when a workload carries the label selected by the Service. */
export const workloadMatchesServiceSelector = (
  workload: NodeLike,
  nodeMap: NodeLookup,
  selector: string
): boolean => Boolean(selector) && collectWorkloadSelectorLabels(workload, nodeMap).has(selector);

/** Finds edges pointing at a node from any outgoing-edge map. */
export const collectIncomingEdges = (
  nodeId: string,
  edgeMap?: Map<string, EdgeLike[]>
): EdgeLike[] => {
  if (!edgeMap) return [];
  const incoming: EdgeLike[] = [];
  for (const edges of edgeMap.values()) {
    for (const edge of edges) {
      if (edge.target === nodeId) incoming.push(edge);
    }
  }
  return incoming;
};

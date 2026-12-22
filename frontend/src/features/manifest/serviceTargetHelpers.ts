/**
 * Service target resolution helpers (selectors, StatefulSet detection, ports, and types).
 */

import { resolveEffectiveServiceSelector } from '@/features/simulation/serviceSelectorResolver';
import {
  sanitizeName,
  normalizeServiceType,
  isHeadlessServiceType,
  resolveServiceClusterIP,
  isValidPort,
  VALID_EXTERNAL_TRAFFIC_POLICIES,
  WORKLOAD_TYPES,
  type NormalizedServiceType,
} from './sharedPrimitives';

/** Returns a valid NodePort when the Service is externally accessible and exposes one. */
export const determineServiceNodePort = (nodeData: any): number | undefined => {
  const serviceType = normalizeServiceType(nodeData.serviceType);
  const isExternallyAccessible = serviceType === 'NodePort' || serviceType === 'LoadBalancer';
  if (!isExternallyAccessible || nodeData.yamlSettings?.nodePort === false || nodeData.yamlSettings?.serviceType === false) {
    return undefined;
  }
  const port = Number(nodeData.nodePort);
  return Number.isInteger(port) && port >= 30000 && port <= 32767 ? port : undefined;
};

/** Checks whether a Service is an ingress controller or explicitly targets an Ingress. */
export const isTargetingIngress = (
  node: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>
): boolean => {
  const serviceType = normalizeServiceType(node.data?.serviceType);
  if (serviceType !== 'LoadBalancer' && serviceType !== 'NodePort') {
    return false;
  }
  if (Array.isArray(node.data?.ingressTargets) && node.data.ingressTargets.length > 0) {
    return true;
  }
  if (node.data?.selector) {
    for (const [, n] of nodeMap) {
      if (n.type === 'Ingress' && (n.data?.label === node.data.selector || n.id === node.data.selector)) {
        return true;
      }
    }
  }
  const outgoing = sourceEdgeMap.get(node.id) || [];
  for (const e of outgoing) {
    const target = nodeMap.get(e.target);
    if (target?.type === 'Ingress') {
      return true;
    }
  }
  return false;
};

/** Builds the Service selector from explicit config, edges, or the Service name. */
export const determineServiceSelector = (
  node: any,
  name: string,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
): Record<string, string> => {
  if (isTargetingIngress(node, nodeMap, sourceEdgeMap)) {
    return {
      'app.kubernetes.io/name': 'ingress-nginx',
      'app.kubernetes.io/component': 'controller',
    };
  }

  const selector = resolveEffectiveServiceSelector(
    node,
    nodeMap,
    sourceEdgeMap.get(node.id) || [],
    targetEdgeMap?.get(node.id) || [],
    name
  );
  return { app: selector };
};

/** Returns true for StatefulSet nodes and their child pods. */
export const isStatefulWorkloadNode = (n: any, nodeMap: Map<string, any>): boolean => {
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
export const hasStatefulWorkloadInEdges = (
  edges: any[],
  nodeMap: Map<string, any>,
  endpoint: 'source' | 'target'
): boolean =>
  edges.some((edge) => isStatefulWorkloadNode(nodeMap.get(edge[endpoint]), nodeMap));

/** Checks whether a workload matches a StatefulSet Service selector. */
export const matchesStatefulSelector = (
  candidate: any,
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
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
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
  nodeMap: Map<string, any>,
  endpoint: 'source' | 'target',
  types: Set<string>
): any => {
  for (const edge of edges) {
    const candidate = nodeMap.get(edge[endpoint]);
    if (candidate && types.has(candidate.type)) {
      return candidate;
    }
  }
  return null;
};

/** Finds the workload connected to or selected by a Service. */
export const findConnectedWorkloadForService = (
  node: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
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
        WORKLOAD_TYPES.has(candidate.type) &&
        matchesNodeReference(candidate, selector, sanitizedSelector)
    ) ?? null
  );
};

/** Resolves a workload port from the workload or one of its child pods. */
export const resolveWorkloadPort = (workload: any, nodeMap: Map<string, any>): number | undefined => {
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
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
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

/** Resolves the effective Service type and ClusterIP, including headless Services. */
export const resolveServiceTypeAndClusterIP = (
  data: any,
  serviceType: NormalizedServiceType,
  isStatefulTarget: boolean
): { specType: NormalizedServiceType; clusterIP?: string } => {
  if (isHeadlessServiceType(data.serviceType) || (isStatefulTarget && serviceType === 'ClusterIP')) {
    return { specType: 'ClusterIP', clusterIP: 'None' };
  }
  return { specType: serviceType, clusterIP: resolveServiceClusterIP(data.clusterIP) };
};

/** Validates externalTrafficPolicy for externally exposed Services. */
export const resolveExternalTrafficPolicy = (
  data: any,
  serviceType: NormalizedServiceType
): string | undefined => {
  const isNodePortType = serviceType === 'LoadBalancer' || serviceType === 'NodePort';
  if (data.yamlSettings?.externalTrafficPolicy === false || data.yamlSettings?.serviceType === false || !isNodePortType) {
    return undefined;
  }
  const candidate = typeof data.externalTrafficPolicy === 'string' ? data.externalTrafficPolicy.trim() : '';
  return VALID_EXTERNAL_TRAFFIC_POLICIES.has(candidate) ? candidate : undefined;
};

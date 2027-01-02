/**
 * Service target resolution helpers (selectors, StatefulSet detection, ports, and types).
 */

import { resolveEffectiveServiceSelector } from '@/lib/serviceSelectorResolver';
import {
  findNodeInEdgesByType,
  matchesNodeReference,
  resolveServiceTargetPort,
} from '@/lib/serviceTargetPortResolver';
import {
  sanitizeName,
  normalizeServiceType,
  isHeadlessServiceType,
  resolveServiceClusterIP,
  VALID_EXTERNAL_TRAFFIC_POLICIES,
  type NormalizedServiceType,
} from './sharedPrimitives';

export { findNodeInEdgesByType, matchesNodeReference, resolveServiceTargetPort };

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
const isTargetingIngress = (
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
  for (const edge of outgoing) {
    const target = nodeMap.get(edge.target);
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
const isStatefulWorkloadNode = (n: any, nodeMap: Map<string, any>): boolean => {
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
  edges: any[],
  nodeMap: Map<string, any>,
  endpoint: 'source' | 'target'
): boolean =>
  edges.some((edge) => isStatefulWorkloadNode(nodeMap.get(edge[endpoint]), nodeMap));

/** Checks whether a workload matches a StatefulSet Service selector. */
const matchesStatefulSelector = (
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

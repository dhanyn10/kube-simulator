/**
 * Service target resolution helpers (selectors, StatefulSet detection, ports, and types).
 */

import { resolveEffectiveServiceSelector } from '@/lib/serviceSelectorResolver';
import {
  determineServiceNodePort,
  findNodeInEdgesByType,
  isServiceTargetingStatefulSet,
  matchesNodeReference,
  resolveServiceTargetPort,
} from '@/lib/serviceTargetPortResolver';
import {
  normalizeServiceType,
  isHeadlessServiceType,
  resolveServiceClusterIP,
  VALID_EXTERNAL_TRAFFIC_POLICIES,
  type NormalizedServiceType,
} from './sharedPrimitives';

export {
  determineServiceNodePort,
  findNodeInEdgesByType,
  isServiceTargetingStatefulSet,
  matchesNodeReference,
  resolveServiceTargetPort,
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

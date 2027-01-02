/**
 * Service target resolution helpers (selectors, StatefulSet detection, ports, and types).
 */

import { resolveEffectiveServiceSelector } from '@/lib/serviceSelectorResolver';
import {
  determineServiceNodePort,
  findNodeInEdgesByType,
  isServiceTargetingIngress,
  isServiceTargetingStatefulSet,
  matchesNodeReference,
  resolveServiceTargetPort,
} from '@/lib/serviceTargetPortResolver';
import {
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

/** Builds the Service selector from explicit config, edges, or the Service name. */
export const determineServiceSelector = (
  node: any,
  name: string,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
): Record<string, string> => {
  if (isServiceTargetingIngress(node, nodeMap, sourceEdgeMap)) {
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

/**
 * Service manifest builder.
 */

import { normalizeServiceType, normalizePort, DEFAULT_SERVICE_PORT } from './sharedPrimitives';
import {
  determineServiceNodePort,
  determineServiceSelector,
  isServiceTargetingStatefulSet,
  resolveServiceTargetPort,
  resolveServiceTypeAndClusterIP,
  resolveExternalTrafficPolicy,
} from './serviceTargetHelpers';

/** Builds a Kubernetes Service manifest from a canvas Service node. */
export const buildServiceManifest = (
  node: any,
  metadata: any,
  name: string,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
) => {
  const serviceType = normalizeServiceType(node.data.serviceType);
  const nodePort = determineServiceNodePort(node.data);
  const servicePort = normalizePort(node.data.port, DEFAULT_SERVICE_PORT);

  const portObject: Record<string, any> = {
    protocol: 'TCP',
    port: servicePort,
  };

  const targetPort = resolveServiceTargetPort(
    node,
    portObject.port,
    nodeMap,
    sourceEdgeMap,
    targetEdgeMap
  );

  if (targetPort !== undefined) {
    portObject.targetPort = targetPort;
  }
  if (nodePort !== undefined) {
    portObject.nodePort = nodePort;
  }

  const selectorObject = determineServiceSelector(node, name, nodeMap, sourceEdgeMap, targetEdgeMap);
  const isStatefulTarget = isServiceTargetingStatefulSet(node, nodeMap, sourceEdgeMap, targetEdgeMap);
  const { specType, clusterIP } = resolveServiceTypeAndClusterIP(node.data, serviceType, isStatefulTarget);

  return {
    apiVersion: 'v1',
    kind: 'Service',
    metadata,
    spec: {
      type: node.data.yamlSettings?.serviceType !== false ? specType : undefined,
      clusterIP,
      ports: [portObject],
      selector:
        node.data.yamlSettings?.selector !== false
          ? selectorObject
          : undefined,
      externalTrafficPolicy: resolveExternalTrafficPolicy(node.data, serviceType),
    },
  };
};

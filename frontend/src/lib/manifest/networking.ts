/**
 * Service and Ingress manifest builders for the client-side Kubernetes exporter.
 * The functions resolve selectors, ports, namespaces, and ingress backends from graph data.
 */

import { DEFAULT_CLOUD_INGRESS_HOST, normalizeIngressEnvironment, normalizeIngressPath } from '../utils';
import { resolveIngressNamespaceId } from '../ingressPaths';
import { sanitizeName, normalizePort, normalizeServiceType, isHeadlessServiceType, resolveServiceClusterIP, resolveIngressHost, resolveIngressClassName, isValidPort, DEFAULT_SERVICE_PORT, VALID_EXTERNAL_TRAFFIC_POLICIES, WORKLOAD_TYPES, type NormalizedServiceType, type IngressPathRuleInput, INGRESS_PATH_TYPES } from './shared';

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

/** Resolves the app label used by a Service selector for a workload node. */
export const resolveWorkloadAppLabel = (target: any, nodeMap: Map<string, any>): string | null => {
  if (!target) return null;
  if (target.type === 'Pod' && target.parentId) {
    const parent = nodeMap.get(target.parentId);
    if (parent && ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(parent.type)) {
      return sanitizeName(parent.data?.label || parent.id) || null;
    }
  }
  if (['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(target.type)) {
    return target.data?.label ? sanitizeName(target.data.label) : null;
  }
  return null;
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

  const configuredSelector = sanitizeName(node.data?.selector || '');
  if (configuredSelector) {
    return { app: configuredSelector };
  }

  const outgoing = sourceEdgeMap.get(node.id) || [];
  for (const e of outgoing) {
    const resolved = resolveWorkloadAppLabel(nodeMap.get(e.target), nodeMap);
    if (resolved) {
      return { app: resolved };
    }
  }

  if (targetEdgeMap) {
    const incoming = targetEdgeMap.get(node.id) || [];
    for (const e of incoming) {
      const resolved = resolveWorkloadAppLabel(nodeMap.get(e.source), nodeMap);
      if (resolved) {
        return { app: resolved };
      }
    }
  }

  return { app: sanitizeName(name) };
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

/** Builds one Ingress path entry with a validated path type and backend Service. */
export const buildIngressPathEntry = (
  rule: IngressPathRuleInput,
  defaultServiceName: string,
  defaultServicePort: number
): Record<string, any> | null => {
  const serviceName = sanitizeName(rule.serviceName || defaultServiceName);
  if (!serviceName) return null;

  const pathType = rule.pathType && INGRESS_PATH_TYPES.has(rule.pathType) ? rule.pathType : 'Prefix';
  const entry: Record<string, any> = { pathType };
  entry.path = normalizeIngressPath(rule.path || '/');
  entry.backend = {
    service: {
      name: serviceName,
      port: { number: normalizePort(rule.servicePort, defaultServicePort) },
    },
  };
  return entry;
};

/** Builds de-duplicated Ingress path rules from node config or connected Services. */
export const buildIngressRulePaths = (
  nodeData: any,
  connectedServices: Array<{ name: string; port: number }>,
  defaultServiceName: string,
  defaultServicePort: number
): any[] => {
  if (nodeData?.yamlSettings?.backendService === false) return [];

  let candidates: IngressPathRuleInput[];
  if (Array.isArray(nodeData?.ingressPaths) && nodeData.ingressPaths.length > 0) {
    candidates = nodeData.ingressPaths;
  } else if (connectedServices.length > 1) {
    candidates = connectedServices.map((svc) => ({
      path: `/${svc.name.replace(/-service$/, '')}`,
      serviceName: svc.name,
      servicePort: svc.port,
    }));
  } else {
    candidates = [
      {
        path: nodeData?.ingressPath || '/',
        serviceName: defaultServiceName,
        servicePort: defaultServicePort,
      },
    ];
  }

  const paths: any[] = [];
  const seenPaths = new Set<string>();
  for (const rule of candidates) {
    const entry = buildIngressPathEntry(rule, defaultServiceName, defaultServicePort);
    if (!entry) continue;
    const key = entry.path;
    if (seenPaths.has(key)) continue;
    seenPaths.add(key);
    paths.push(entry);
  }
  return paths;
};

/** Collects same-namespace Services connected to an Ingress. */
export const collectConnectedIngressServices = (
  ingressNode: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
): Array<{ name: string; port: number }> => {
  const connectedServices: Array<{ name: string; port: number }> = [];
  const namespaceId = resolveIngressNamespaceId(ingressNode);
  const nodeId = ingressNode?.id || '';

  const addService = (target: any) => {
    if (target?.type !== 'Service') return;
    const targetNamespace = target.parentId || target.data?.parentId || null;
    if (namespaceId ? targetNamespace !== namespaceId : Boolean(targetNamespace)) return;
    const sName = sanitizeName(target?.data?.label || target?.id || '');
    const sPort = normalizePort(target?.data?.port, 80);
    if (sName && !connectedServices.some((s) => s.name === sName)) {
      connectedServices.push({ name: sName, port: sPort });
    }
  };

  for (const e of sourceEdgeMap.get(nodeId) || []) {
    addService(nodeMap.get(e.target));
  }
  if (targetEdgeMap) {
    for (const e of targetEdgeMap.get(nodeId) || []) {
      addService(nodeMap.get(e.source));
    }
  }

  return connectedServices;
};

/** Builds a Kubernetes Ingress manifest from a canvas Ingress node. */
export const buildIngressManifest = (
  node: any,
  metadata: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
) => {
  const connectedServices = collectConnectedIngressServices(node, nodeMap, sourceEdgeMap, targetEdgeMap);
  const configuredServiceName = node.data?.backendServiceName || node.data?.serviceName || '';
  const serviceName = sanitizeName(configuredServiceName || connectedServices[0]?.name || '');
  const fallbackPort = configuredServiceName
    ? node.data?.servicePort
    : connectedServices[0]?.port || node.data?.servicePort || 80;
  const defaultServicePort = normalizePort(fallbackPort, 80);

  const isCloud = normalizeIngressEnvironment(node.data?.ingressEnvironment) === 'cloud';
  const defaultHost = isCloud ? DEFAULT_CLOUD_INGRESS_HOST : undefined;
  const host = resolveIngressHost(node.data?.ingressHost || defaultHost);
  const ingressClassName = resolveIngressClassName(node.data?.ingressClassName);
  const tlsSecretName = isCloud && node.data?.yamlSettings?.tls !== false
    ? sanitizeName(String(node.data?.ingressTlsSecretName || ''))
    : '';
  const hasConfiguredPaths = Array.isArray(node.data?.ingressPaths) && node.data.ingressPaths.length > 0;
  const shouldBuildPaths = hasConfiguredPaths || Boolean(serviceName);
  const paths = shouldBuildPaths
    ? buildIngressRulePaths(node.data, connectedServices, serviceName, defaultServicePort)
    : [];

  const rule: any = { host };
  if (paths.length > 0) {
    rule.http = { paths };
  }

  return {
    apiVersion: 'networking.k8s.io/v1',
    kind: 'Ingress',
    metadata,
    spec: {
      ingressClassName,
      rules: [rule],
      ...(tlsSecretName ? { tls: [{ hosts: [host], secretName: tlsSecretName }] } : {}),
    },
  };
};


/**
 * Ingress path and connected-service resolution helpers.
 */

import { normalizeIngressPath } from '@/lib/utils';
import { resolveIngressNamespaceId } from '@/features/config/ingressPaths';
import {
  resolveManifestName,
  sanitizeName,
  normalizePort,
  INGRESS_PATH_TYPES,
  type IngressPathRuleInput,
} from './sharedPrimitives';

/** Builds one Ingress path entry with a validated path type and backend Service. */
const buildIngressPathEntry = (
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
      path: `/${svc.name.endsWith('-service') ? svc.name.slice(0, -'-service'.length) : svc.name}`,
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
    const hasIdentity = Boolean(target?.data?.label || target?.id);
    const sName = hasIdentity ? resolveManifestName(target) : '';
    const sPort = normalizePort(target?.data?.port, 80);
    if (sName && !connectedServices.some((s) => s.name === sName)) {
      connectedServices.push({ name: sName, port: sPort });
    }
  };

  for (const edge of sourceEdgeMap.get(nodeId) || []) {
    addService(nodeMap.get(edge.target));
  }
  if (targetEdgeMap) {
    for (const edge of targetEdgeMap.get(nodeId) || []) {
      addService(nodeMap.get(edge.source));
    }
  }

  return connectedServices;
};

/**
 * Ingress manifest builder.
 */

import { DEFAULT_CLOUD_INGRESS_HOST, normalizeIngressEnvironment } from '@/lib/utils';
import {
  sanitizeName,
  normalizePort,
  resolveIngressHost,
  resolveIngressClassName,
} from './sharedPrimitives';
import { buildIngressRulePaths, collectConnectedIngressServices } from './ingressHelpers';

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

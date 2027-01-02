/**
 * Shared primitives, defaults, and validation helpers used by the manifest builders.
 */

import { DEFAULT_LOCAL_INGRESS_HOST, isValidRfc1123Host, sanitizeSlug } from '@/lib/utils';

export { sanitizeConfigKey } from '@/lib/configKey';

export {
  DEFAULT_SERVICE_PORT,
  WORKLOAD_TYPES,
  isControllerWorkloadNode,
  isHeadlessServiceType,
  isValidPort,
  normalizePort,
  normalizeServiceType,
  resolveEffectiveWorkloadKind,
  sanitizeName,
  type EffectiveWorkloadKind,
  type NormalizedServiceType,
} from '@/lib/serviceTargetPortResolver';

const MANIFEST_NAME_FALLBACKS: Record<string, string> = {
  Pod: 'pod',
  Deployment: 'deployment',
  StatefulSet: 'statefulset',
  ReplicaSet: 'replicaset',
  Service: 'service',
  Ingress: 'ingress',
  Namespace: 'namespace',
  ConfigMap: 'configmap',
  Secret: 'secret',
  PVC: 'pvc',
  HPA: 'hpa',
  VPA: 'vpa',
  Role: 'role',
};

const sanitizeStringName = (value: unknown): string =>
  typeof value === 'string' ? sanitizeSlug(value) : '';

/**
 * Resolves a non-empty Kubernetes-safe name for a canvas node, falling back to
 * baseName/name/id and finally the node type when the label sanitizes to empty.
 */
export const resolveManifestName = (node: any): string => {
  const candidates = [
    node?.data?.label,
    node?.data?.baseName,
    node?.data?.name,
    node?.id,
  ];
  for (const candidate of candidates) {
    const sanitized = sanitizeStringName(candidate);
    if (sanitized) return sanitized;
  }
  const typeFallback = MANIFEST_NAME_FALLBACKS[String(node?.type || '')];
  return typeFallback || sanitizeStringName(node?.type) || 'resource';
};

/** Normalizes a Secret's `type` field, defaulting to Opaque when empty. */
export const resolveSecretType = (value: unknown): string => {
  if (typeof value !== 'string') return 'Opaque';
  const trimmed = value.trim();
  return trimmed || 'Opaque';
};

/** Normalizes workload replicas to a non-negative integer, defaulting to 1 when invalid. */
export const resolveManifestReplicas = (value: unknown): number => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 1;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.floor(parsed));
  }
  return 1;
};

/** Ingress class used when a node does not provide a valid class name. */
const DEFAULT_INGRESS_CLASS_NAME = 'nginx';
/** Kubernetes Ingress path types accepted by the manifest generator. */
export const INGRESS_PATH_TYPES = new Set(['Exact', 'Prefix']);
/** External traffic policies accepted for NodePort and LoadBalancer services. */
export const VALID_EXTERNAL_TRAFFIC_POLICIES = new Set(['Cluster', 'Local']);

/** Raw ingress path rule supplied by the UI or derived from connected services. */
export type IngressPathRuleInput = {
  path?: string;
  pathType?: string;
  serviceName?: string;
  servicePort?: number | string;
};

const isDecimalOctet = (value: string): boolean =>
  value.length > 0 &&
  value.length <= 3 &&
  Array.from(value).every((char) => char >= '0' && char <= '9') &&
  Number(value) <= 255;

/** Validates an explicit ClusterIP or the special value "None". */
export const resolveServiceClusterIP = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim();
  if (candidate === 'None') return 'None';
  const octets = candidate.split('.');
  return octets.length === 4 && octets.every(isDecimalOctet) ? candidate : undefined;
};

/** Normalizes and validates an ingress host, falling back to localhost. */
export const resolveIngressHost = (host: unknown): string => {
  const candidate = typeof host === 'string' ? host.trim().toLowerCase() : '';
  return candidate && isValidRfc1123Host(candidate) ? candidate : DEFAULT_LOCAL_INGRESS_HOST;
};

/** Normalizes and validates an ingress class name, falling back to nginx. */
export const resolveIngressClassName = (value: unknown): string => {
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return candidate && isValidRfc1123Host(candidate) ? candidate : DEFAULT_INGRESS_CLASS_NAME;
};


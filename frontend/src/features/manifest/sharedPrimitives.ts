/**
 * Shared primitives, defaults, and validation helpers used by the manifest builders.
 */

import { DEFAULT_LOCAL_INGRESS_HOST, isValidRfc1123Host, sanitizeSlug } from '@/lib/utils';

/** Node types that can own child pods and produce workload manifests. */
export const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

/** Converts a canvas label into a DNS-safe Kubernetes resource name. */
export const sanitizeName = (label: string): string => {
  if (!label) return '';
  return sanitizeSlug(label);
};

/** Ingress class used when a node does not provide a valid class name. */
const DEFAULT_INGRESS_CLASS_NAME = 'nginx';
/** Default service port used when a node does not provide a valid port. */
export const DEFAULT_SERVICE_PORT = 80;
/** Kubernetes Ingress path types accepted by the manifest generator. */
export const INGRESS_PATH_TYPES = new Set(['Exact', 'Prefix']);
/** Service types accepted by the manifest generator. */
const VALID_SERVICE_TYPES = new Set(['ClusterIP', 'NodePort', 'LoadBalancer']);
/** External traffic policies accepted for NodePort and LoadBalancer services. */
export const VALID_EXTERNAL_TRAFFIC_POLICIES = new Set(['Cluster', 'Local']);

/** Raw ingress path rule supplied by the UI or derived from connected services. */
export type IngressPathRuleInput = {
  path?: string;
  pathType?: string;
  serviceName?: string;
  servicePort?: number | string;
};

/** Returns true when the value is a valid TCP port between 1 and 65535. */
export const isValidPort = (value: unknown): boolean => {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
};

/** Normalizes a port to a number, falling back when the value is invalid. */
export const normalizePort = (value: unknown, fallback: number): number =>
  isValidPort(value) ? Number(value) : fallback;

/** Service type normalized to one of the Kubernetes-supported values. */
export type NormalizedServiceType = 'ClusterIP' | 'NodePort' | 'LoadBalancer';

/** Normalizes an unknown service type to ClusterIP. */
export const normalizeServiceType = (value: unknown): NormalizedServiceType => {
  const candidate = typeof value === 'string' ? value.trim() : '';
  return VALID_SERVICE_TYPES.has(candidate) ? (candidate as NormalizedServiceType) : 'ClusterIP';
};

/** Returns true for the simulator pseudo service type "Headless". */
export const isHeadlessServiceType = (value: unknown): boolean =>
  typeof value === 'string' && value.trim() === 'Headless';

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

const isConfigKeyChar = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? -1;
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    ch === '_' ||
    ch === '.' ||
    ch === '-'
  );
};

/**
 * Sanitizes a ConfigMap or Secret key to conform to Kubernetes key naming conventions
 * (alphanumeric characters, '-', '_' or '.').
 */
export const sanitizeConfigKey = (key: string): string => {
  if (!key) return '';
  const trimmed = key.trim();
  let sanitized = '';
  for (let charIndex = 0; charIndex < trimmed.length; charIndex++) {
    const ch = trimmed.charAt(charIndex);
    sanitized += isConfigKeyChar(ch) ? ch : '_';
  }
  let result = '';
  let lastWasUnderscore = false;
  for (let charIndex = 0; charIndex < sanitized.length; charIndex++) {
    const ch = sanitized.charAt(charIndex);
    if (ch === '_') {
      if (!lastWasUnderscore) {
        result += '_';
        lastWasUnderscore = true;
      }
    } else {
      result += ch;
      lastWasUnderscore = false;
    }
  }
  return result;
};

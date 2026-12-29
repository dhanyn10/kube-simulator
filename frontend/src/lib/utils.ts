import type { K8sNodeData } from '@/types';
import { sanitizeSlug } from './stringHelpers';

export { classNames } from './classNames';
export {
  trimDashes,
  sanitizeSlug,
  cleanProjectName,
  beautifyYaml,
  toWindowsDisplayPath,
} from './stringHelpers';
export {
  stripVersionPrefix,
  stripTrailingNumberSuffix,
  stripPodHashSuffix,
  replaceWhitespaceWithDash,
  splitTokens,
  escapeRegExpMeta,
} from './stringParsingHelpers';
export {
  isValidRfc1123Host,
  DEFAULT_LOCAL_INGRESS_HOST,
  DEFAULT_CLOUD_INGRESS_HOST,
  normalizeIngressEnvironment,
  isLocalhostHost,
  normalizeIngressPath,
} from './ingressHostHelpers';
export type { IngressEnvironment } from './ingressHostHelpers';
export {
  parseCPU,
  parseMemory,
  formatCPU,
  formatMemory,
  getPodQoSClass,
  validateResourceLimits,
} from './resourceUnits';
export type { PodQoSClass } from './resourceUnits';

/**
 * Recursively calculates the absolute top-left canvas position (x, y) of a React Flow node
 * by traversing up its parent container hierarchy and summing relative position offsets.
 *
 * @param nodeId - ID of the target node.
 * @param currentNodes - Array of all active canvas nodes.
 * @returns Object containing absolute `{ x, y }` coordinates relative to the canvas origin.
 */
export const getAbsPos = (nodeId: string, currentNodes: any[]): { x: number, y: number } => {
  const targetNode = currentNodes.find(node => node.id === nodeId);
  if (!targetNode?.position) return { x: 0, y: 0 };
  if (!targetNode.parentId) return targetNode.position;
  const parentAbsPos = getAbsPos(targetNode.parentId, currentNodes);
  return { x: targetNode.position.x + parentAbsPos.x, y: targetNode.position.y + parentAbsPos.y };
};

/**
 * Generates a cryptographically secure pseudo-random floating-point number in the range `[0, 1)`.
 * Prefers Web Crypto API (`crypto.getRandomValues`) when available, falling back safely to
 * `Math.random()` in environments lacking crypto primitives.
 *
 * @returns Pseudo-random number between 0 (inclusive) and 1 (exclusive).
 */
export const safeRandom = (): number => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const array = new Uint32Array(1);
    globalThis.crypto.getRandomValues(array);
    return array[0] / (0xffffffff + 1);
  }
  const nowMicroseconds = performance.now() * 1000;
  return (nowMicroseconds % 1000) / 1000;
};

/**
 * Generates a unique random string ID for dynamic canvas nodes and components.
 * Uses base-36 encoding derived from `safeRandom()`.
 *
 * @param prefix - Optional prefix prepended to the generated identifier (e.g. `'pod'`).
 * @returns Unique string identifier (e.g. `'pod-a1b2c3d4'`).
 */
export const randomId = (prefix: string = ''): string => {
  const suffix = safeRandom().toString(36).substring(2, 11);
  return prefix ? `${prefix}-${suffix}` : suffix;
};

/**
 * Generates a random alphanumeric hash string of specified length for Kubernetes pod names.
 *
 * @param length - Desired length of the random hash string (default: 5).
 * @returns Lowercase alphanumeric hash string (e.g. `'x8k2p'`).
 */
export const generateRandomHash = (length = 5): string => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let index = 0; index < length; index++) {
    const charIndex = Math.floor(safeRandom() * chars.length);
    result += chars[charIndex];
  }
  return result;
};

/**
 * Generates a standard Kubernetes pod name formatted strictly as `baseName-podHash-replicaSuffix`.
 *
 * @param baseName - Static base application/deployment name (e.g. `'myapp'`).
 * @param podHash - Deployment group hash (e.g. `'k98z'`).
 * @param replicaSuffix - Unique per-pod replica suffix (e.g. `'m1aa'`).
 * @returns Formatted full pod name (e.g. `'myapp-k98z-m1aa'`).
 */
export const formatPodName = (baseName: string, podHash?: string, replicaSuffix?: string, totalReplicas?: number): string => {
  const cleanBase = sanitizeSlug(baseName || 'pod');
  if (totalReplicas !== undefined && totalReplicas <= 1) {
    return cleanBase;
  }
  const parts = [cleanBase];
  if (podHash) parts.push(podHash);
  if (replicaSuffix) parts.push(replicaSuffix);
  return parts.join('-');
};

const POD_HASH_LENGTH = 5;

/**
 * Extracts a Kubernetes pod template hash from a pod label,
 * ignoring the trailing replica suffix when present.
 */
export const parsePodHashFromLabel = (label?: string, replicaSuffix?: string): string => {
  if (!label) return '';
  const segments = label.split('-').filter(Boolean);
  if (segments.length === 0) return '';

  const lastSegment = segments[segments.length - 1];
  if (replicaSuffix && lastSegment === replicaSuffix && segments.length >= 2) {
    return segments[segments.length - 2];
  }

  if (segments.length >= 3) {
    const hashSegment = segments[segments.length - 2];
    if (lastSegment.length === POD_HASH_LENGTH && hashSegment.length === POD_HASH_LENGTH) {
      return hashSegment;
    }
  }

  return lastSegment.length === POD_HASH_LENGTH ? lastSegment : '';
};

/** Resolves the effective pod template hash for a Pod or workload node. */
export const resolvePodHash = (
  data: Partial<K8sNodeData>,
  isStateful: boolean
): string => {
  if (isStateful) return '';
  if (data.podHash) return data.podHash;
  return parsePodHashFromLabel(data.label, data.replicaSuffix) || generateRandomHash(POD_HASH_LENGTH);
};

/** Builds a consistent pod label from base name, template hash, and replica suffix. */
export const buildPodLabel = (
  baseName: string,
  podHash?: string,
  replicaSuffix?: string
): string => formatPodName(baseName, podHash, replicaSuffix);

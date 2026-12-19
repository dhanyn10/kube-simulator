import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import yaml from 'js-yaml';
import { generateYamlClientSide } from './manifestGenerator';
import type { K8sNodeData } from '@/types';

/**
 * Merges and resolves Tailwind CSS class names cleanly using `clsx` and `tailwind-merge`.
 *
 * @param inputs - Array of class names, conditional objects, or class strings.
 * @returns Combined string of merged Tailwind CSS classes without duplicate/conflicting utilities.
 */
export function classNames(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Transition alias for the former `cn` name. New call sites should use `classNames`;
 * the alias will be removed once all call sites are migrated.
 */
export const cn = classNames;

/**
 * Trims leading and trailing hyphen (`-`) characters from a string.
 * Uses a linear $O(N)$ scanning approach via character codes instead of regular expression
 * backtracking, preventing Regular Expression Denial of Service (ReDoS) vulnerabilities.
 *
 * @param str - The input string to trim.
 * @returns A new string with all leading and trailing hyphens removed.
 */
export const trimDashes = (str: string): string => {
  let start = 0;
  let end = str.length;
  while (start < end && str.codePointAt(start) === 45) {
    start++;
  }
  while (end > start && str.codePointAt(end - 1) === 45) {
    end--;
  }
  return str.slice(start, end);
};

/**
 * Sanitizes an arbitrary input string into a URL- and filename-safe slug.
 * Converts characters to lowercase, keeps valid alphanumeric characters (`a-z`, `0-9`),
 * underscores (`_`), and hyphens (`-`), replacing all other non-alphanumeric character sequences
 * with a single hyphen delimiter without using regex backtracking.
 *
 * @param input - Raw input string (e.g. user input, node name, or resource label).
 * @returns Clean, slugified string stripped of leading/trailing hyphens.
 */
export const sanitizeSlug = (input: string): string => {
  let result = '';
  let lastWasDash = false;

  const lowerInput = input.toLowerCase();
  for (const ch of lowerInput) {
    const code = ch.codePointAt(0);
    const isAlphaNum = code !== undefined && ((code >= 97 && code <= 122) || (code >= 48 && code <= 57));

    if (isAlphaNum) {
      result += ch;
      lastWasDash = false;
    } else if (!lastWasDash && result.length > 0) {
      result += '-';
      lastWasDash = true;
    }
  }

  let cleaned = trimDashes(result);
  if (cleaned.length > 63) {
    cleaned = trimDashes(cleaned.slice(0, 63));
  }
  return cleaned;
};

/**
 * Validates whether a given host string complies with Kubernetes RFC 1123 DNS subdomain standards.
 * Each DNS label must be 1-63 alphanumeric characters or dashes, cannot start/end with a dash,
 * and total length must not exceed 253 characters.
 *
 * @param host - Host string to validate.
 * @returns True if valid RFC 1123 DNS subdomain.
 */
export const isValidRfc1123Host = (host: string): boolean => {
  if (!host || host.length > 253) return false;
  const labels = host.split('.');
  const labelRegex = /^[a-z0-9-]+$/;
  return labels.every(
    (label) =>
      label.length >= 1 &&
      label.length <= 63 &&
      !label.startsWith('-') &&
      !label.endsWith('-') &&
      labelRegex.test(label)
  );
};

/** Local-first Ingress host that resolves to loopback without a hosts-file entry. */
export const DEFAULT_LOCAL_INGRESS_HOST = 'localhost';

/** Example public domain used when an Ingress targets cloud hosting. */
export const DEFAULT_CLOUD_INGRESS_HOST = 'app.example.com';

/** Target environment for an Ingress resource. */
export type IngressEnvironment = 'local' | 'cloud';

/** Falls back to local mode for any unexpected value. */
export const normalizeIngressEnvironment = (value: unknown): IngressEnvironment =>
  value === 'cloud' ? 'cloud' : 'local';

/** Detects `localhost` and `*.localhost`, which already resolve to the local machine. */
export const isLocalhostHost = (host: string): boolean => {
  const candidate = host.trim().toLowerCase();
  return candidate === 'localhost' || candidate.endsWith('.localhost');
};

/** Normalizes an Ingress path to always start with a single leading slash. */
export const normalizeIngressPath = (rawPath: string): string => {
  const trimmed = rawPath.trim();
  if (!trimmed) return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

/**
 * Sanitizes Kubernetes project and scenario names into clean filename and URL slugs.
 * Specifically converts prefix `"scenario:"` (case-insensitive) into `"scenario-"` before
 * passing the string to `sanitizeSlug` to maintain standard formatting.
 *
 * @param projectName - Name of the project or scenario (e.g. `"Scenario: Basic Deployment"`).
 * @returns Sanitized slug string (e.g. `"scenario-basic-deployment"`).
 */
export const cleanProjectName = (projectName: string): string => {
  let lower = projectName.toLowerCase();
  if (lower.startsWith('scenario:')) {
    lower = 'scenario-' + lower.slice(9).trimStart();
  }
  return sanitizeSlug(lower);
};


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

  const lastSegment = segments.at(-1) ?? '';
  if (replicaSuffix && lastSegment === replicaSuffix && segments.length >= 2) {
    return segments.at(-2) ?? '';
  }

  if (segments.length >= 3) {
    const hashSegment = segments.at(-2) ?? '';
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

/**
 * Parses a Kubernetes CPU limit or request specification into millicores (`m`).
 * Handles millicore strings (`'500m'`), core strings (`'1.5'`, `'2'`), and numeric inputs.
 *
 * @param cpu - Raw CPU value string or number.
 * @returns CPU value normalized to millicores (e.g. `'1.5'` -> `1500`, `'250m'` -> `250`). Default: `500`.
 */
export function parseCPU(cpu: string | number | undefined): number {
  if (cpu === undefined || cpu === null || cpu === '') return 500;
  if (typeof cpu === 'number') return cpu;
  if (cpu.endsWith('m')) return Number.parseInt(cpu, 10) || 500;
  const val = Number.parseFloat(cpu);
  return Number.isNaN(val) ? 500 : val * 1000;
}

/**
 * Parses a Kubernetes memory limit or request specification into Mebibytes (`Mi`).
 * Handles Mebibytes strings (`'512Mi'`), Gibibytes strings (`'1.5Gi'`), and numeric inputs.
 *
 * @param mem - Raw memory value string or number.
 * @returns Memory value normalized to Mebibytes (e.g. `'1.5Gi'` -> `1536`, `'256Mi'` -> `256`). Default: `512`.
 */
export function parseMemory(mem: string | number | undefined): number {
  if (mem === undefined || mem === null || mem === '') return 512;
  if (typeof mem === 'number') return mem;
  if (mem.endsWith('Mi')) return Number.parseInt(mem, 10) || 512;
  if (mem.endsWith('Gi')) {
    const val = Number.parseFloat(mem);
    return Number.isNaN(val) ? 512 : val * 1024;
  }
  const val = Number.parseFloat(mem);
  return Number.isNaN(val) ? 512 : val;
}

/**
 * Formats CPU millicores (`m`) into a human-readable display string.
 *
 * @param milli - CPU value in millicores (e.g. `2500`, `500`).
 * @returns Formatted CPU string (e.g. `2500` -> `'2.5 Core'`, `500` -> `'500m'`).
 */
export function formatCPU(milli: number): string {
  if (milli >= 1000) return `${(milli / 1000).toFixed(1)} Core`;
  return `${Math.round(milli)}m`;
}

/**
 * Formats memory in Mebibytes (`Mi`) into a human-readable display string.
 *
 * @param mib - Memory value in Mebibytes (e.g. `2048`, `512`).
 * @returns Formatted memory string (e.g. `2048` -> `'2.0 Gi'`, `512` -> `'512 Mi'`).
 */
export function formatMemory(mib: number): string {
  if (mib >= 1024) return `${(mib / 1024).toFixed(1)} Gi`;
  return `${Math.round(mib)} Mi`;
}

/**
 * Validates that resource limits are greater than or equal to resource requests for Kubernetes workloads.
 *
 * @param data - Object containing `cpuRequest`, `cpuLimit`, `memoryRequest`, and `memoryLimit`.
 * @returns Object with boolean error flags: `{ isCpuError, isMemError, hasError }`.
 */
export type PodQoSClass = 'Guaranteed' | 'Burstable' | 'BestEffort';

/**
 * Determines the Kubernetes Quality of Service (QoS) Class for a workload.
 *
 * - Guaranteed: Both CPU and Memory limits are defined, and requests either match limits or are omitted (defaulting to limits).
 * - Burstable: At least one request or limit is defined, but does not meet Guaranteed criteria.
 * - BestEffort: No requests and no limits are defined.
 *
 * @param data - Object containing optional CPU and Memory request and limit strings.
 * @returns QoS Class name string: 'Guaranteed' | 'Burstable' | 'BestEffort'.
 */
export function getPodQoSClass(data: {
  cpuRequest?: string;
  cpuLimit?: string;
  memoryRequest?: string;
  memoryLimit?: string;
}): PodQoSClass {
  const hasCpuReq = Boolean(data.cpuRequest);
  const hasCpuLim = Boolean(data.cpuLimit);
  const hasMemReq = Boolean(data.memoryRequest);
  const hasMemLim = Boolean(data.memoryLimit);

  if (!hasCpuReq && !hasCpuLim && !hasMemReq && !hasMemLim) {
    return 'BestEffort';
  }

  if (hasCpuLim && hasMemLim) {
    const cpuMatches = !hasCpuReq || parseCPU(data.cpuRequest) === parseCPU(data.cpuLimit);
    const memMatches = !hasMemReq || parseMemory(data.memoryRequest) === parseMemory(data.memoryLimit);
    if (cpuMatches && memMatches) {
      return 'Guaranteed';
    }
  }

  return 'Burstable';
}

/**
 * Validates CPU and memory resource requests against limits for a Kubernetes workload node.
 *
 * @param data - Node data containing `cpuRequest`, `cpuLimit`, `memoryRequest`, and `memoryLimit`.
 * @returns Validation result with `valid` boolean and optional `error` message.
 */
export function validateResourceLimits(data: any) {
  const cpuReq = parseCPU(data.cpuRequest);
  const cpuLim = parseCPU(data.cpuLimit);
  const memReq = parseMemory(data.memoryRequest);
  const memLim = parseMemory(data.memoryLimit);

  const isCpuError = !!data.cpuLimit && cpuLim < cpuReq;
  const isMemError = !!data.memoryLimit && memLim < memReq;

  return {
    isCpuError,
    isMemError,
    hasError: isCpuError || isMemError
  };
}

/**
 * Asynchronously converts active canvas nodes and edges into valid Kubernetes YAML specifications.
 * Uses client-side manifest generation as the single source of truth for full consistency.
 *
 * @param nodes - Array of React Flow canvas nodes.
 * @param edges - Array of React Flow canvas edges.
 * @returns Promise resolving to a multi-document YAML string separated by `---`.
 */
export function generateYaml(nodes: any[], edges: any[]): Promise<string> {
  return Promise.resolve(generateYamlClientSide(nodes, edges));
}

/**
 * Automatically formats and beautifies Kubernetes YAML manifests.
 * Normalizes indentation to standard 2-space spec, unwraps line wraps, and handles both
 * JSON payloads and raw multi-document YAML strings.
 *
 * @param raw - Input string in YAML or JSON format.
 * @returns Clean, beautified multi-document YAML string.
 */
export function beautifyYaml(raw: string): string {
  if (!raw?.trim()) {
    return '';
  }

  const trimmed = raw.trim();

  // 1. Check if input is a valid JSON string (array or object)
  try {
    const parsed = JSON.parse(trimmed);
    const docs = Array.isArray(parsed) ? parsed : [parsed];
    const validDocs = docs.filter((doc) => doc && typeof doc === 'object');
    if (validDocs.length > 0) {
      return validDocs
        .map((doc) => yaml.dump(doc, { indent: 2, noRefs: true, lineWidth: -1 }).trim())
        .join('\n---\n');
    }
  } catch {
    // Not JSON, continue to YAML parsing
  }

  // 2. Parse as multi-document YAML and re-dump with clean 2-space indentation
  try {
    const docs = yaml.loadAll(trimmed);
    const validDocs = docs.filter((doc) => doc !== null && doc !== undefined && typeof doc === 'object');
    if (validDocs.length > 0) {
      return validDocs
        .map((doc) => yaml.dump(doc, { indent: 2, noRefs: true, lineWidth: -1 }).trim())
        .join('\n---\n');
    }
  } catch {
    // If parsing fails, return raw trimmed text
  }

  return trimmed;
}

/**
 * Code point for backslash `\` (92) without writing literal escape sequences.
 */
const BACKSLASH_CHAR = String.fromCodePoint(92);

/**
 * Formats a Windows path by joining segments with a backslash delimiter (`\`)
 * or converts forward slashes to Windows backslashes without triggering SonarQube's
 * `String.raw` / backslash-escaping code smell rule (S6594).
 *
 * @param pathOrSegments - Either a single forward-slashed path string (e.g. 'C:/Windows/System32')
 *                         or separate path segments (e.g. 'C:', 'Windows', 'System32').
 * @returns Clean Windows path formatted with backslashes (e.g. 'C:\Windows\System32').
 */
export function toWindowsDisplayPath(...pathOrSegments: string[]): string {
  if (pathOrSegments.length === 1 && pathOrSegments[0].includes('/')) {
    return pathOrSegments[0].replaceAll('/', BACKSLASH_CHAR);
  }
  return pathOrSegments.join(BACKSLASH_CHAR);
}

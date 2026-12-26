/** Pure helpers for reusable resource limit items and their node references. */

import { Node } from '@xyflow/react';
import { K8sNodeData, K8sResourceLimitItem, ResourceLimitOverrides } from '@/types';

const VALUE_KEYS = ['cpuRequest', 'cpuLimit', 'memoryRequest', 'memoryLimit'] as const;

/** Node data can arrive as a typed slice or as a generic record from persisted nodes. */
export type ResourceLimitNodeData = Partial<K8sNodeData> | Record<string, unknown>;

const asRecord = (data: ResourceLimitNodeData | undefined): Record<string, any> | undefined =>
  data as Record<string, any> | undefined;

/** Returns canonical values, accepting legacy field names from older projects. */
export const normalizeResourceLimitItem = (item: K8sResourceLimitItem): K8sResourceLimitItem => ({
  ...item,
  cpuRequest: item.cpuRequest ?? item.requestCpu,
  cpuLimit: item.cpuLimit ?? item.limitCpu,
  memoryRequest: item.memoryRequest ?? item.requestMemory,
  memoryLimit: item.memoryLimit ?? item.limitMemory,
});

/** Applies non-empty per-node overrides on top of a library item. */
export const resolveResourceLimitItem = (
  item: K8sResourceLimitItem | undefined | null,
  overrides?: ResourceLimitOverrides
): K8sResourceLimitItem | null => {
  if (!item) return null;
  const base = normalizeResourceLimitItem(item);
  const resolved = { ...base };
  for (const key of VALUE_KEYS) {
    const override = overrides?.[key];
    if (override !== undefined && override !== '') resolved[key] = override;
  }
  return resolved;
};

/** Finds the effective item referenced by a node, with legacy fallbacks. */
export const getNodeResourceLimitItem = (
  data: ResourceLimitNodeData | undefined,
  items: K8sResourceLimitItem[]
): K8sResourceLimitItem | null => {
  const raw = asRecord(data);
  if (!raw) return null;

  const referenced = raw.resourceLimitItemId
    ? items.find((item) => item.id === raw.resourceLimitItemId)
    : undefined;
  if (referenced) return resolveResourceLimitItem(referenced, raw.resourceLimitOverrides);

  const attached = Array.isArray(raw.resourceLimits) ? raw.resourceLimits[0] : undefined;
  if (attached) return resolveResourceLimitItem(attached, raw.resourceLimitOverrides);

  const flatValues: Record<string, string> = {
    cpuRequest: raw.cpuRequest ?? raw.requestCpu,
    cpuLimit: raw.cpuLimit ?? raw.limitCpu,
    memoryRequest: raw.memoryRequest ?? raw.requestMemory,
    memoryLimit: raw.memoryLimit ?? raw.limitMemory,
  };
  const hasFlatValue = VALUE_KEYS.some((key) => Boolean(flatValues[key]));
  if (!hasFlatValue) return null;
  const flatItem: K8sResourceLimitItem = {
    id: raw.resourceLimitItemId || `flat-${String(raw.label || 'workload')}`,
    name: String(raw.label || 'Resource Limit'),
  };
  for (const key of VALUE_KEYS) flatItem[key] = flatValues[key];
  return resolveResourceLimitItem(flatItem, raw.resourceLimitOverrides);
};

/** Builds the node patch that attaches an item as the single active limit source. */
export const getResourceLimitPatch = (
  data: ResourceLimitNodeData | undefined,
  item: K8sResourceLimitItem,
  overrides?: ResourceLimitOverrides
): Partial<K8sNodeData> => {
  const resolved = resolveResourceLimitItem(item, overrides ?? asRecord(data)?.resourceLimitOverrides);
  if (!resolved) return {};
  const patch: Partial<K8sNodeData> = {
    resourceLimitItemId: resolved.id,
    resourceLimits: [resolved],
  };
  const valuePatch = patch as Record<string, unknown>;
  for (const key of VALUE_KEYS) valuePatch[key] = resolved[key];
  return patch;
};

/** Builds the node patch that releases a node from a reusable item. */
export const clearResourceLimitPatch = (
  data: ResourceLimitNodeData | undefined,
  itemId: string
): Partial<K8sNodeData> => {
  const raw = asRecord(data);
  const isReferenced = raw?.resourceLimitItemId === itemId;
  const isAttached = (raw?.resourceLimits ?? []).some((item: K8sResourceLimitItem) => item?.id === itemId);
  if (!isReferenced && !isAttached) return {};

  const patch: Partial<K8sNodeData> = {
    resourceLimits: (raw?.resourceLimits ?? []).filter((item: K8sResourceLimitItem) => item?.id !== itemId),
  };
  if (isReferenced) {
    patch.resourceLimitItemId = undefined;
    patch.resourceLimitOverrides = undefined;
    const valuePatch = patch as Record<string, unknown>;
    for (const key of VALUE_KEYS) valuePatch[key] = undefined;
  }
  return patch;
};

/** Finds a ResourceLimit node connected to any of the given workload IDs. */
export const getConnectedResourceLimitItem = (
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, Node>
): K8sResourceLimitItem | null => {
  for (const id of targetIDs) {
    const connectedNode = [...(targetEdgeMap.get(id) ?? []), ...(sourceEdgeMap.get(id) ?? [])]
      .map((edge) => nodeMap.get(edge.source === id ? edge.target : edge.source))
      .find((node) => node?.type === 'ResourceLimit');
    if (!connectedNode) continue;
    const data = connectedNode.data as K8sNodeData;
    const item: K8sResourceLimitItem = {
      id: String(data?.resourceLimitItemId || connectedNode.id),
      name: String(data?.label || 'Resource Limit'),
    };
    for (const key of VALUE_KEYS) item[key] = data?.[key];
    return resolveResourceLimitItem(item);
  }
  return null;
};

/** Counts nodes that reference an item directly or through a legacy attached array. */
export const countResourceLimitUsage = (nodes: Node[], itemId: string): number =>
  nodes.filter((node) => {
    const data = node.data as K8sNodeData;
    return data?.resourceLimitItemId === itemId ||
      (Array.isArray(data?.resourceLimits) && data.resourceLimits.some((item) => item?.id === itemId));
  }).length;

/** Adds a missing item reference to nodes that only carry legacy attached values. */
export const migrateNodeResourceLimitData = (data: ResourceLimitNodeData): Partial<K8sNodeData> | null => {
  const raw = asRecord(data);
  if (raw?.resourceLimitItemId) return null;
  const attached = Array.isArray(raw?.resourceLimits) ? raw.resourceLimits[0] : undefined;
  if (!attached) return null;
  return getResourceLimitPatch(data, attached);
};

/** Normalizes a whole library so legacy names never reach edit or manifest paths. */
export const normalizeResourceLimitItems = (items: K8sResourceLimitItem[]): K8sResourceLimitItem[] =>
  items.map(normalizeResourceLimitItem);

/**
 * Merges reusable limit items embedded in loaded/imported nodes into the library.
 * This keeps a profile created in one canvas available in every other canvas.
 */
export const mergeEmbeddedResourceLimitItems = (
  nodes: Node[],
  library: K8sResourceLimitItem[]
): { items: K8sResourceLimitItem[]; added: K8sResourceLimitItem[] } => {
  const knownIds = new Set(library.map((item) => item.id));
  const knownNames = new Set(library.map((item) => item.name));
  const added: K8sResourceLimitItem[] = [];

  for (const node of nodes) {
    const data = node?.data as K8sNodeData | undefined;
    const attached = Array.isArray(data?.resourceLimits) ? data.resourceLimits : [];
    for (const raw of attached) {
      const item = raw as K8sResourceLimitItem | undefined;
      const id = String(item?.id || '');
      const name = String(item?.name || '');
      if (!id || !name || knownIds.has(id) || knownNames.has(name)) continue;
      knownIds.add(id);
      knownNames.add(name);
      added.push(normalizeResourceLimitItem(item as K8sResourceLimitItem));
    }
  }

  return { items: added.length > 0 ? [...library, ...added] : library, added };
};

type QuantityValidation = { value?: number; error?: string };

const parseDecimalNumber = (value: string): number | null => {
  if (value.length === 0) return null;
  let dotIndex = -1;
  for (let digitIndex = 0; digitIndex < value.length; digitIndex++) {
    const code = value.codePointAt(digitIndex) ?? -1;
    if (code >= 48 && code <= 57) continue;
    if (code === 46 && dotIndex === -1) {
      dotIndex = digitIndex;
      continue;
    }
    return null;
  }
  if (dotIndex !== -1 && (dotIndex === 0 || dotIndex === value.length - 1)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const MEMORY_FACTORS: Record<string, number> = {
  Ki: 1 / 1024, Mi: 1, Gi: 1024, Ti: 1024 * 1024,
  K: 1000 / (1024 * 1024), M: 1000 / 1024, G: 1000, T: 1000 * 1024,
};
const MEMORY_UNITS = ['Ki', 'Mi', 'Gi', 'Ti', 'K', 'M', 'G', 'T'];

/** Validates CPU quantities without silently substituting defaults. */
export const parseCpuQuantity = (input: string): QuantityValidation => {
  const trimmed = input.trim();
  let numericPart = trimmed;
  let isMillis = false;
  if (trimmed.endsWith('m')) {
    isMillis = true;
    numericPart = trimmed.slice(0, -1);
  }
  const parsed = parseDecimalNumber(numericPart);
  if (parsed === null) return { error: 'CPU harus seperti 500m atau 1.5' };
  const value = isMillis ? parsed : parsed * 1000;
  return value > 0 ? { value } : { error: 'CPU harus lebih besar dari 0' };
};

/** Validates memory quantities without silently substituting defaults. */
export const parseMemoryQuantity = (input: string): QuantityValidation => {
  const trimmed = input.trim();
  let numericPart = trimmed;
  let unit: string | undefined;
  for (const candidate of MEMORY_UNITS) {
    if (trimmed.endsWith(candidate)) {
      unit = candidate;
      numericPart = trimmed.slice(0, -candidate.length);
      break;
    }
  }
  const parsed = parseDecimalNumber(numericPart);
  if (parsed === null) return { error: 'Memory harus seperti 256Mi, 1Gi, atau 1048576' };
  const multiplier = unit ? MEMORY_FACTORS[unit] : 1 / (1024 * 1024);
  const value = parsed * multiplier;
  return Number.isFinite(value) && value > 0 ? { value } : { error: 'Memory harus lebih besar dari 0' };
};

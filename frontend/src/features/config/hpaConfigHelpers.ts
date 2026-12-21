import { K8sNodeData } from '@/types';
import { parseCpuQuantity, parseMemoryQuantity } from '@/features/workload/resourceLimitItems';

/** Re-exported creation default; the single source lives in `lib/hpaConfig`. */
export { HPA_DEFAULT_MAX_REPLICAS } from '@/features/workload/hpaConfig';
export const HPA_TARGET_MIN_PERCENT = 1;
export const HPA_TARGET_MAX_PERCENT = 100;

const positiveInt = (value: number, fallback: number): number => {
  const parsed = Math.floor(value);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
};

/**
 * Keeps min <= max while editing. Raising min also raises max; lowering max
 * also lowers min. No creation default is injected here: once the HPA exists,
 * its saved values are the only source of truth.
 */
export const clampReplicaRange = (
  minReplicas: number,
  maxReplicas: number,
  changed: 'min' | 'max' = 'min'
): { minReplicas: number; maxReplicas: number } => {
  let min = positiveInt(minReplicas, 1);
  let max = positiveInt(maxReplicas, 1);

  // The field the user just edited wins; the other boundary follows it.
  if (changed === 'min') {
    max = Math.max(min, max);
  } else {
    min = Math.min(min, max);
  }

  return { minReplicas: min, maxReplicas: max };
};

const VALUE_FALLBACK = {
  cpu: '500m',
  memory: '256Mi',
} as const;

type ResourceKind = keyof typeof VALUE_FALLBACK;

const parseQuantity = (kind: ResourceKind, value: string) =>
  kind === 'cpu' ? parseCpuQuantity(value) : parseMemoryQuantity(value);

/**
 * Fills missing requests and limits so the HPA has a usable request for every
 * configured metric. Limits stay optional, but an existing limit below its
 * request is raised to the request instead of leaving an invalid pair.
 */
export const resolveMissingLimits = (data?: K8sNodeData): Record<string, string> => {
  const updates: Record<string, string> = {};
  const pairs: Array<[
    ResourceKind,
    'cpuRequest' | 'memoryRequest',
    'cpuLimit' | 'memoryLimit',
  ]> = [
    ['cpu', 'cpuRequest', 'cpuLimit'],
    ['memory', 'memoryRequest', 'memoryLimit'],
  ];

  for (const [kind, requestKey, limitKey] of pairs) {
    const request = data?.[requestKey] || data?.[limitKey] || VALUE_FALLBACK[kind];
    const limit = data?.[limitKey] || request;

    if (!data?.[requestKey]) updates[requestKey] = request;
    if (!data?.[limitKey]) {
      updates[limitKey] = limit;
    } else {
      const parsedRequest = parseQuantity(kind, request);
      const parsedLimit = parseQuantity(kind, limit);
      if (!parsedRequest.error && !parsedLimit.error && (parsedLimit.value ?? 0) < (parsedRequest.value ?? 0)) {
        updates[limitKey] = request;
      }
    }
  }

  return updates;
};

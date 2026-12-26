import { Node, Edge } from '@xyflow/react';
import { K8sResourceLimitItem } from '@/types';
import {
  ResourceLimitNodeData,
  getNodeResourceLimitItem,
  parseCpuQuantity,
  parseMemoryQuantity,
} from './resourceLimitItems';
import { HpaMetric, HpaMetricConfig, resolveWorkloadHpaConfigs } from './hpaConfig';

export type { HpaMetric, HpaMetricConfig } from './hpaConfig';

export interface HpaResourceStatus {
  valid: boolean;
  missing: HpaMetric[];
  invalid: HpaMetric[];
}

/**
 * Checks whether a target node has a Resource Limit attached, connected, or defined.
 *
 * @param targetNode The canvas node to inspect.
 * @param nodes List of canvas nodes.
 * @param edges List of canvas edges.
 * @returns boolean True if target node has a Resource Limit.
 */
export function hasResourceLimitAttachedOrConnected(
  targetNode: Node | undefined | null,
  nodes: Node[],
  edges: Edge[]
): boolean {
  if (!targetNode) return false;

  const data = targetNode.data as any;
  if (!data) return false;

  // Check 1: Attached Resource Limits array in data
  if (Array.isArray(data.resourceLimits) && data.resourceLimits.length > 0) {
    return true;
  }

  // Check 2: Explicit cpuLimit/cpuRequest properties set on data
  if (data.cpuLimit || data.cpuRequest || data.memoryLimit || data.memoryRequest) {
    return true;
  }

  // Check 3: Connected ResourceLimit node via edge
  const hasConnectedResourceLimitNode = edges.some(
    (edge) => edge.target === targetNode.id && nodes.find((node) => node.id === edge.source)?.type === 'ResourceLimit'
  );
  if (hasConnectedResourceLimitNode) {
    return true;
  }

  return false;
}

/**
 * Resolves which HPA metric sources apply to a workload using the shared
 * autoscaler resolver, so validation and simulation agree on active metrics.
 */
export function getWorkloadHpaConfigs(
  workloadId: string,
  data: ResourceLimitNodeData | undefined,
  nodes: Node[],
  edges: Edge[]
): HpaMetricConfig[] {
  return resolveWorkloadHpaConfigs({ id: workloadId, data }, nodes, edges).configs;
}

/**
 * Returns the metrics an HPA actually scales on. CPU is always active because
 * the simulation falls back to the 50% CPU target; memory is only active when
 * a memory target is configured.
 */
export function getActiveHpaMetrics(configs: HpaMetricConfig[] = []): HpaMetric[] {
  if (configs.some((config) => Number(config.targetMemory) > 0)) return ['cpu', 'memory'];
  return ['cpu'];
}

type MetricCheck = 'missing' | 'invalid' | null;

const checkMetricResource = (
  metric: HpaMetric,
  request: string | undefined,
  limit: string | undefined
): MetricCheck => {
  const parse = metric === 'cpu' ? parseCpuQuantity : parseMemoryQuantity;
  if (!request) return 'missing';

  const parsedRequest = parse(request);
  if (parsedRequest.error) return 'invalid';

  if (limit) {
    const parsedLimit = parse(limit);
    if (parsedLimit.error) return 'invalid';
    if ((parsedLimit.value ?? 0) < (parsedRequest.value ?? 0)) return 'invalid';
  }

  return null;
};

/**
 * Validates the effective Resource Limit for the metrics an HPA scales on.
 * Missing requests block the HPA because utilization is request based; limits
 * are optional but must not be smaller than the request when present.
 */
export function getHpaResourceStatus(
  data: ResourceLimitNodeData | undefined,
  items: K8sResourceLimitItem[] = [],
  configs: HpaMetricConfig[] = []
): HpaResourceStatus {
  const limit = getNodeResourceLimitItem(data, items);
  const missing: HpaMetric[] = [];
  const invalid: HpaMetric[] = [];

  for (const metric of getActiveHpaMetrics(configs)) {
    const request = metric === 'cpu' ? limit?.cpuRequest : limit?.memoryRequest;
    const limitValue = metric === 'cpu' ? limit?.cpuLimit : limit?.memoryLimit;
    const result = checkMetricResource(metric, request, limitValue);
    if (result === 'missing') missing.push(metric);
    if (result === 'invalid') invalid.push(metric);
  }

  return { valid: missing.length === 0 && invalid.length === 0, missing, invalid };
}

/** True when the effective Resource Limit can support the configured HPA metrics. */
export function hasUsableHpaResources(
  data: ResourceLimitNodeData | undefined,
  items: K8sResourceLimitItem[] = [],
  configs: HpaMetricConfig[] = []
): boolean {
  return getHpaResourceStatus(data, items, configs).valid;
}

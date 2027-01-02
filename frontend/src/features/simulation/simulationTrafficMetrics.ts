import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { safeRandom } from '@/lib/utils';
import { getNodeResourceLimitItem, parseCpuQuantity, parseMemoryQuantity } from '@/domain/k8s/resourceLimitItems';
import { evaluateImageResourceConsumption } from '@/constants/imageCharacteristics';
import {
  createMetricSeriesRing,
  getMetricSeriesRing,
  METRIC_SERIES_CAPACITY,
} from '@/lib/metricSeriesRing';
import { SimulationContext } from './simulationTypes';

export const MAX_IN_MEMORY_METRIC_POINTS = METRIC_SERIES_CAPACITY;

const LATENCY_BASE_MS = 5;
const LATENCY_QUEUE_MS = 20;
const LATENCY_OVERLOAD_MS_PER_RATIO = 120;
const LATENCY_THROTTLED_MS = 80;
const LATENCY_OOM_MS = 150;
const LATENCY_MAX_MS = 1000;

/**
 * Models response latency as queueing delay relative to the image's safe traffic
 * capacity, plus throttling/OOM penalties. Zero traffic means no requests to measure.
 */
export const calculateResponseLatencyMs = (
  incomingTraffic: number,
  trafficPerReplica: number,
  safeCapacityRpm: number,
  isThrottled: boolean,
  isOOM: boolean
): number => {
  if (incomingTraffic <= 0) return 0;

  const utilization = safeCapacityRpm > 0 ? trafficPerReplica / safeCapacityRpm : 1;
  const queueingMs = utilization <= 1
    ? LATENCY_QUEUE_MS * utilization * utilization
    : LATENCY_QUEUE_MS + (utilization - 1) * LATENCY_OVERLOAD_MS_PER_RATIO;
  const penaltyMs = (isThrottled ? LATENCY_THROTTLED_MS : 0) + (isOOM ? LATENCY_OOM_MS : 0);

  return Math.round(Math.min(LATENCY_MAX_MS, LATENCY_BASE_MS + queueingMs + penaltyMs));
};

/** Resolves an optional request, falling back to the limit for legacy projects. */
const resolveRequestValue = (
  rawRequest: string | undefined,
  fallback: number,
  parse: (input: string) => { value?: number }
): number => {
  if (!rawRequest) return fallback;
  return parse(rawRequest).value ?? fallback;
};

/**
 * Computes CPU, Memory, and response latency metrics for a workload node based on traffic load.
 */
export const calculateResourceMetrics = (dep: Node, incomingTraffic: number, ctx: SimulationContext) => {
  const deploymentData = dep.data as K8sNodeData;
  const replicas = (deploymentData.replicas as number) || 1;
  const limit = getNodeResourceLimitItem(deploymentData, ctx.resourceLimitItems ?? []);
  const cpuLimitMilli = limit?.cpuLimit ? parseCpuQuantity(limit.cpuLimit).value ?? 0 : 0;
  const memLimitMiB = limit?.memoryLimit ? parseMemoryQuantity(limit.memoryLimit).value ?? 0 : 0;

  // Kubernetes HPA utilization is measured against the request, while the limit
  // remains the hard ceiling where throttling/OOM occurs. Old projects that only
  // define a limit keep working because the request falls back to it. VPA update
  // modes may override the effective request at runtime.
  const runtime = ctx.runtimeStore?.get(dep.id);
  const effectiveCpuRequest = runtime?.vpaAppliedCpuRequest ?? deploymentData.vpaAppliedCpuRequest ?? limit?.cpuRequest;
  const effectiveMemRequest = runtime?.vpaAppliedMemoryRequest ?? deploymentData.vpaAppliedMemoryRequest ?? limit?.memoryRequest;
  const cpuRequestMilli = resolveRequestValue(effectiveCpuRequest, cpuLimitMilli, parseCpuQuantity);
  const memRequestMiB = resolveRequestValue(effectiveMemRequest, memLimitMiB, parseMemoryQuantity);

  const imageName = (deploymentData.image as string) || 'nginx:latest';
  const noiseVal = safeRandom() * 20 - 10;
  const computed = evaluateImageResourceConsumption(imageName, incomingTraffic, replicas, noiseVal);

  const cpuValue = cpuLimitMilli > 0 ? Math.max(10, Math.min(computed.cpuValue, cpuLimitMilli)) : computed.cpuValue;
  const memValue = memLimitMiB > 0 ? Math.max(10, Math.min(computed.memValue, memLimitMiB)) : computed.memValue;

  const isThrottled = cpuLimitMilli > 0 && cpuValue >= cpuLimitMilli;
  const isOOM = memLimitMiB > 0 && memValue >= memLimitMiB;

  const cpuPercent = cpuRequestMilli > 0 ? (cpuValue / cpuRequestMilli) * 100 : 0;
  const memoryPercent = memRequestMiB > 0 ? (memValue / memRequestMiB) * 100 : 0;

  const characteristics = computed.characteristics;
  const safeCapacityRpm = characteristics.maxTrafficRpm * characteristics.spikeToleranceRatio;
  const trafficPerReplica = incomingTraffic / Math.max(1, replicas);
  const latencyMs = calculateResponseLatencyMs(
    incomingTraffic,
    trafficPerReplica,
    safeCapacityRpm,
    isThrottled,
    isOOM
  );

  // Metric charts share one global 24h clock. Using the first Internet node's
  // profile minute would mislabel every workload when multiple Internet nodes
  // run different profiles at different times.
  const minuteIndex = (ctx.ticks || 0) % 1440;

  const existing = ctx.newMetrics[dep.id];
  let ring = getMetricSeriesRing(existing);
  if (!ring) {
    const series = createMetricSeriesRing(MAX_IN_MEMORY_METRIC_POINTS);
    ring = getMetricSeriesRing(series)!;
    if (existing && existing.length > 0) {
      ring.seed(existing);
    }
    ctx.newMetrics[dep.id] = series;
  }

  const nextPoint = {
    cpuPercent,
    memoryPercent,
    cpuValue,
    memoryValue: memValue,
    cpuRequest: cpuRequestMilli,
    memoryRequest: memRequestMiB,
    cpuLimit: cpuLimitMilli,
    memoryLimit: memLimitMiB,
    isThrottled,
    isOOM,
    trafficRpm: incomingTraffic,
    latencyMs,
    replicas,
    minuteIndex,
    tickIndex: ctx.ticks,
    timestamp: Date.now(),
  };

  // O(1) ring append: no per-tick array copy and no object allocation churn.
  ring.appendOrReplace(nextPoint);

  return { cpuPercent, memoryPercent, isOOM, cpuValue, memValue };
};

import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary } from './types';
import { calculateDynamicYMax } from './chartAxisHelpers';
import { CHART_PALETTE, calculateSeriesStats } from './chartSeriesHelpers';
import { resolveMemoryLimit } from './chartThresholdHelpers';
import type {
  NetworkPanelData,
  ReplicasPanelData,
  SystemMonitorChartData,
  TimeSeriesPanelData,
} from './systemMonitorChartData';
import {
  buildBucketAverageSeries,
  buildNetworkBucketArrays,
  lastFiniteValue,
  toMetricNumber,
  type NetworkBucketAccumulator,
  type WorkloadState,
} from './incrementalBucketHelpers';

const buildTimeSeriesPanel = (
  metrics: Record<string, SimulationMetricPoint[]>,
  deployments: DeploymentSummary[],
  workloads: Map<string, WorkloadState>,
  capacity: number,
  metricKey: 'cpuPercent' | 'memoryValue',
  maxVal: number
): TimeSeriesPanelData => {
  let peak = 0;
  const series = deployments.map((dep, idx) => {
    const state = workloads.get(dep.id);
    const data = state
      ? buildBucketAverageSeries(state.buckets[metricKey], capacity)
      : [];
    const lastPoint = metrics[dep.id]?.at(-1);
    const isOverloaded = Boolean(lastPoint?.isThrottled || lastPoint?.isOOM);
    const color = isOverloaded ? '#ef4444' : CHART_PALETTE[idx % CHART_PALETTE.length];
    for (const value of data) {
      if (value > peak) peak = value;
    }
    const stats = calculateSeriesStats(dep.id, dep.label, color, data, lastPoint);
    return { ...stats, data };
  });
  const floor = metricKey === 'memoryValue'
    ? resolveMemoryLimit(deployments, metrics, maxVal)
    : maxVal;
  const dynamicMax = calculateDynamicYMax(peak > 0 ? [peak] : [], floor);
  return { dynamicMax, series };
};

const buildNetworkPanel = (
  network: NetworkBucketAccumulator,
  capacity: number
): NetworkPanelData => {
  const { trafficArr, latArr } = buildNetworkBucketArrays(network, capacity);
  const dynamicMaxRpm = calculateDynamicYMax(trafficArr, 100, 1.2);
  return {
    trafficData: trafficArr,
    currentTrafficRpm: lastFiniteValue(trafficArr),
    currentLatency: lastFiniteValue(latArr),
    dynamicMaxRpm,
  };
};

const buildReplicasPanel = (
  metrics: Record<string, SimulationMetricPoint[]>,
  deployments: DeploymentSummary[],
  workloads: Map<string, WorkloadState>,
  capacity: number
): ReplicasPanelData => {
  const series = deployments.map((dep, idx) => {
    const state = workloads.get(dep.id);
    const data = state
      ? buildBucketAverageSeries(state.buckets.replicas, capacity)
      : [];
    const latest = metrics[dep.id]?.at(-1);
    const current = Math.round(toMetricNumber(latest?.replicas)) || dep.replicas || 1;
    return {
      id: dep.id,
      label: dep.label,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      current,
      data,
    };
  });
  let peak = 0;
  for (const item of series) {
    if (item.current > peak) peak = item.current;
    for (const value of item.data) {
      if (value > peak) peak = value;
    }
  }
  const dynamicMaxReplicas = calculateDynamicYMax(peak > 0 ? [peak] : [], 5, 1.25);
  return { series, dynamicMaxReplicas };
};

/** Builds panel models from incrementally-maintained bucket states. */
export const buildIncrementalChartData = (
  metrics: Record<string, SimulationMetricPoint[]>,
  deployments: DeploymentSummary[],
  workloads: Map<string, WorkloadState>,
  network: NetworkBucketAccumulator,
  capacity: number
): SystemMonitorChartData => ({
  cpu: buildTimeSeriesPanel(metrics, deployments, workloads, capacity, 'cpuPercent', 100),
  memory: buildTimeSeriesPanel(metrics, deployments, workloads, capacity, 'memoryValue', 256),
  network: buildNetworkPanel(network, capacity),
  replicas: buildReplicasPanel(metrics, deployments, workloads, capacity),
});

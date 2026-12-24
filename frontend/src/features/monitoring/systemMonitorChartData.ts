import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary, TimeRangeFilter } from './types';
import {
  CHART_PALETTE,
  aggregateMetricSeries,
  calculateSeriesStats,
  type SeriesStats,
} from './chartSeriesHelpers';
import { calculateDynamicYMax } from './chartAxisHelpers';
import {
  calculateNetworkMetrics,
  calculateReplicaSeries,
} from './networkMetricsHelpers';
import { resolveMemoryLimit } from './chartThresholdHelpers';

export type TimeSeriesMetricKey = 'cpuPercent' | 'memoryPercent' | 'cpuValue' | 'memoryValue';

export interface TimeSeriesSeriesItem extends SeriesStats {
  data: number[];
}

export interface TimeSeriesPanelData {
  dynamicMax: number;
  series: TimeSeriesSeriesItem[];
}

export interface NetworkPanelData {
  trafficData: number[];
  currentTrafficRpm: number;
  currentLatency: number;
  dynamicMaxRpm: number;
}

export interface ReplicasPanelData {
  series: Array<{
    id: string;
    label: string;
    color: string;
    current: number;
    data: number[];
  }>;
  dynamicMaxReplicas: number;
}

export interface SystemMonitorChartData {
  cpu: TimeSeriesPanelData;
  memory: TimeSeriesPanelData;
  network: NetworkPanelData;
  replicas: ReplicasPanelData;
}

/** Aggregates one metric for every deployment and derives the windowed Y scale. */
export const buildTimeSeriesPanelData = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  metricKey: TimeSeriesMetricKey,
  interval: TimeRangeFilter,
  maxVal: number
): TimeSeriesPanelData => {
  let peak = 0;
  const series = deployments.map((dep, idx) => {
    const points = metrics[dep.id] || [];
    const lastPoint = points.at(-1);
    const isOverloaded = Boolean(lastPoint?.isThrottled || lastPoint?.isOOM);
    const color = isOverloaded ? '#ef4444' : CHART_PALETTE[idx % CHART_PALETTE.length];
    const aggregated = aggregateMetricSeries(points, metricKey, interval);
    for (const value of aggregated.data) {
      if (value > peak) peak = value;
    }
    const stats = calculateSeriesStats(dep.id, dep.label, color, aggregated.data, lastPoint);
    return { ...stats, data: aggregated.data };
  });

  const floor = metricKey === 'memoryValue'
    ? resolveMemoryLimit(deployments, metrics, maxVal)
    : maxVal;
  const dynamicMax = calculateDynamicYMax(peak > 0 ? [peak] : [], floor);
  return { dynamicMax, series };
};

/** Computes network ingress series and windowed scale once per metrics update. */
export const buildNetworkPanelData = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  interval: TimeRangeFilter
): NetworkPanelData => {
  const network = calculateNetworkMetrics(deployments, metrics, interval);
  const dynamicMaxRpm = calculateDynamicYMax(network.trafficData, 100, 1.2);
  return { ...network, dynamicMaxRpm };
};

/** Computes replica series and windowed scale once per metrics update. */
export const buildReplicasPanelData = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  interval: TimeRangeFilter
): ReplicasPanelData => {
  const series = calculateReplicaSeries(deployments, metrics, interval);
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

/** Builds every panel's chart model in a single pass per metrics update. */
export const buildSystemMonitorChartData = (
  metrics: Record<string, SimulationMetricPoint[]>,
  deployments: DeploymentSummary[],
  interval: TimeRangeFilter
): SystemMonitorChartData => ({
  cpu: buildTimeSeriesPanelData(deployments, metrics, 'cpuPercent', interval, 100),
  memory: buildTimeSeriesPanelData(deployments, metrics, 'memoryValue', interval, 256),
  network: buildNetworkPanelData(deployments, metrics, interval),
  replicas: buildReplicasPanelData(deployments, metrics, interval),
});

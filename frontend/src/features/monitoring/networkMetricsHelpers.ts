/**
 * Network traffic/latency and replica series helpers for system-monitor panels.
 */

import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary, TimeRangeFilter } from './types';
import { parseIntervalMinutes, getIntervalCapacity } from './chartAxisHelpers';
import {
  CHART_PALETTE,
  buildSvgPoints,
  aggregateMetricSeries,
} from './chartSeriesHelpers';

export interface NetworkMetricsResult {
  trafficData: number[];
  currentTrafficRpm: number;
  currentLatency: number;
}

const aggregateUnindexedTrafficMetrics = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>
) => {
  const trafficArr: number[] = [];
  const latArr: number[] = [];
  deployments.forEach((dep) => {
    const points = metrics[dep.id] || [];
    points.forEach((p, idx) => {
      const traffic = p.trafficRpm ?? 0;
      const lat = p.latencyMs ?? 0;
      trafficArr[idx] = (trafficArr[idx] || 0) + traffic;
      latArr[idx] = Math.max(latArr[idx] || 0, lat);
    });
  });
  return { trafficArr, latArr };
};

const accumulateDeploymentTrafficBuckets = (
  points: SimulationMetricPoint[],
  intervalMinutes: number,
  dayBuckets: number,
  bucketTrafficSum: Map<number, number>,
  bucketSamples: Map<number, Set<string>>,
  bucketLat: Map<number, number>
) => {
  let cycle = 0;
  let lastRawMin = -1;

  for (const p of points) {
    const rawMin = p.minuteIndex ?? 0;
    if (lastRawMin >= 0 && rawMin < lastRawMin) {
      cycle++;
    }
    lastRawMin = rawMin;

    const minIdx = ((rawMin % 1440) + 1440) % 1440;
    const bIdx = cycle * dayBuckets + Math.floor(minIdx / intervalMinutes);
    const traffic = p.trafficRpm ?? 0;
    const lat = p.latencyMs ?? 0;

    bucketTrafficSum.set(bIdx, (bucketTrafficSum.get(bIdx) || 0) + traffic);
    // tickIndex is shared by every workload in a tick, so counting distinct
    // samples keeps this a cluster total instead of a per-workload average.
    const sampleKey = String(p.tickIndex ?? rawMin);
    const samples = bucketSamples.get(bIdx) || new Set<string>();
    samples.add(sampleKey);
    bucketSamples.set(bIdx, samples);

    const existingLat = bucketLat.get(bIdx) || 0;
    if (lat > existingLat) {
      bucketLat.set(bIdx, lat);
    }
  }
};

const aggregateBucketTrafficMetrics = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  intervalMinutes: number,
  interval?: TimeRangeFilter
) => {
  const dayBuckets = Math.max(1, Math.round(1440 / intervalMinutes));
  const capacity = getIntervalCapacity(interval);
  const bucketTrafficSum = new Map<number, number>();
  const bucketSamples = new Map<number, Set<string>>();
  const bucketLat = new Map<number, number>();

  for (const dep of deployments) {
    const points = metrics[dep.id] || [];
    accumulateDeploymentTrafficBuckets(points, intervalMinutes, dayBuckets, bucketTrafficSum, bucketSamples, bucketLat);
  }

  const allIndices = Array.from(bucketTrafficSum.keys()).sort((a, b) => a - b);
  if (allIndices.length === 0) {
    return { trafficArr: [], latArr: [] };
  }

  const firstB = allIndices[0];
  const maxB = allIndices.at(-1)!;

  const fullTraffic: number[] = [];
  const fullLat: number[] = [];
  let lastTraffic = 0;
  let lastLat = 0;

  for (let b = firstB; b <= maxB; b++) {
    const sum = bucketTrafficSum.get(b);
    const sampleCount = bucketSamples.get(b)?.size ?? 0;
    if (sampleCount > 0 && sum !== undefined) {
      lastTraffic = Math.round(sum / sampleCount);
    }
    const lat = bucketLat.get(b);
    if (lat !== undefined) {
      lastLat = lat;
    }
    fullTraffic.push(lastTraffic);
    fullLat.push(lastLat);
  }

  return {
    trafficArr: fullTraffic.slice(-capacity),
    latArr: fullLat.slice(-capacity),
  };
};

/**
 * Computes network traffic time series (RPM) and latency time series (ms) for the
 * system-monitor Network Panel from deployment metrics. Buckets by minute when points
 * have `minuteIndex`, otherwise uses unindexed aggregation.
 *
 * @param deployments - Deployment summaries to chart.
 * @param metrics - Simulation metrics keyed by deployment id.
 * @param interval - Optional time-range filter used for bucketing.
 * @returns `{ trafficData, currentTrafficRpm, currentLatency }`; latest point as 0 when empty.
 */
export const calculateNetworkMetrics = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  interval?: TimeRangeFilter
): NetworkMetricsResult => {
  const intervalMinutes = parseIntervalMinutes(interval);
  const allPoints = Object.values(metrics).flat();
  const hasMinuteIndex = allPoints.some((p) => typeof p.minuteIndex === 'number');

  const { trafficArr, latArr } = hasMinuteIndex
    ? aggregateBucketTrafficMetrics(deployments, metrics, intervalMinutes, interval)
    : aggregateUnindexedTrafficMetrics(deployments, metrics);

  return {
    trafficData: trafficArr,
    currentTrafficRpm: trafficArr.at(-1) || 0,
    currentLatency: latArr.at(-1) || 0,
  };
};

export interface ReplicaSeriesItem {
  id: string;
  label: string;
  color: string;
  current: number;
  data: number[];
  svgPoints: string;
}

/**
 * Collects all replica counts for replica-range determination: each deployment's
 * `replicas` and each metrics point with a numeric `replicas` value.
 *
 * @param deployments - Deployment summaries.
 * @param metrics - Simulation metrics keyed by deployment id.
 * @returns Array of numeric replica counts.
 */
export const extractReplicaCounts = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>
): number[] => {
  const counts: number[] = [];
  deployments.forEach((dep) => {
    counts.push(dep.replicas || 1);
    const points = metrics[dep.id] || [];
    points.forEach((p) => {
      if (typeof p.replicas === 'number') counts.push(p.replicas);
    });
  });
  return counts;
};

/**
 * Builds the replica series items for the system-monitor Replicas Panel: per deployment,
 * aggregates metrics by interval (or flat-mapped points when points lack `minuteIndex`),
 * picks the current replica count (rounded, falling back to `dep.replicas`), and computes
 * the SVG points string.
 *
 * @param deployments - Deployment summaries.
 * @param metrics - Simulation metrics keyed by deployment id.
 * @param interval - Time-range filter used for aggregation.
 * @param dynamicMaxReplicas - Current dynamic maximum replica count (for chart scaling).
 * @returns Array of `ReplicaSeriesItem` (id, label, color, current, data, svgPoints).
 */
export const calculateReplicaSeries = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  interval: TimeRangeFilter | undefined,
  dynamicMaxReplicas: number
): ReplicaSeriesItem[] => {
  return deployments.map((dep, idx) => {
    const color = CHART_PALETTE[idx % CHART_PALETTE.length];
    const points = metrics[dep.id] || [];
    const hasMinuteIndex = points.some((p) => typeof p.minuteIndex === 'number');

    if (!hasMinuteIndex) {
      const data = points.map(() => dep.replicas || 1);
      const current = dep.replicas || 1;
      const capacity = getIntervalCapacity(interval);
      const svgPoints = buildSvgPoints(data, dynamicMaxReplicas, 500, 100, capacity);
      return {
        id: dep.id,
        label: dep.label,
        color,
        current,
        data,
        svgPoints,
      };
    }

    const aggregated = aggregateMetricSeries(points, 'replicas', interval, dynamicMaxReplicas, 500, 100);
    const current = Math.round(aggregated.currentVal) || dep.replicas || 1;
    return {
      id: dep.id,
      label: dep.label,
      color,
      current,
      data: aggregated.data,
      svgPoints: aggregated.svgPoints,
    };
  });
};

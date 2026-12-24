import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary } from './types';

export type MonitoredThreshold = 'normal' | 'warning' | 'critical';

export const getUtilizationThreshold = (percent: number): MonitoredThreshold => {
  if (percent > 85) {
    return 'critical';
  }
  if (percent > 70) {
    return 'warning';
  }
  return 'normal';
};

export const getPodThreshold = (ready: number, total: number): MonitoredThreshold => {
  if (total > 0 && ready < total) {
    return 'warning';
  }
  return 'normal';
};

const SPARKLINE_POINTS = 30;

interface SparklineAccumulator {
  numerator: number;
  denominator: number;
}

const addPointToAccumulator = (
  acc: SparklineAccumulator,
  point: SimulationMetricPoint,
  key: 'cpuPercent' | 'memoryPercent',
  replicas: number
) => {
  if (key === 'cpuPercent') {
    const cpuLimit = point.cpuLimit || 0;
    const hasLimit = typeof point.cpuValue === 'number' && cpuLimit > 0;
    const value = hasLimit ? (point.cpuValue / cpuLimit) * 100 : (point.cpuPercent || 0);
    acc.numerator += value * replicas;
    acc.denominator += replicas;
    return;
  }
  const memoryLimit = point.memoryLimit || 0;
  const hasLimit = typeof point.memoryValue === 'number' && memoryLimit > 0;
  const value = hasLimit ? (point.memoryValue / memoryLimit) * 100 : (point.memoryPercent || 0);
  acc.numerator += value * replicas;
  acc.denominator += replicas;
};

/**
 * Builds a 30-point cluster-wide sparkline aligned by trailing sample slots.
 * Prefers resource-weighted utilization like the KPI totals, falling back to
 * per-point percentages when limit/value fields are absent.
 */
export const extractSparkline = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  key: 'cpuPercent' | 'memoryPercent'
): number[] => {
  const seriesList = deployments
    .map((dep) => ({
      dep,
      points: metrics[dep.id] || [],
    }))
    .filter((entry) => entry.points.length > 0);
  if (seriesList.length === 0) return [];

  const maxLen = Math.min(
    SPARKLINE_POINTS,
    Math.max(...seriesList.map((entry) => entry.points.length))
  );
  const result: number[] = [];
  for (let slot = 0; slot < maxLen; slot++) {
    const acc: SparklineAccumulator = { numerator: 0, denominator: 0 };
    for (const { dep, points } of seriesList) {
      const pointIndex = points.length - maxLen + slot;
      if (pointIndex < 0) continue;
      const point = points[pointIndex];
      if (!point) continue;
      addPointToAccumulator(acc, point, key, dep.replicas || 1);
    }
    result.push(acc.denominator > 0 ? Math.round(acc.numerator / acc.denominator) : 0);
  }
  return result;
};

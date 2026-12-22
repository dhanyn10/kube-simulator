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

export const extractSparkline = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>,
  key: 'cpuPercent' | 'memoryPercent'
): number[] => {
  const firstDeploymentId = deployments[0]?.id;
  if (!firstDeploymentId) {
    return [];
  }
  const points = metrics[firstDeploymentId];
  if (!points || points.length === 0) {
    return [];
  }
  const slice = points.length > 30 ? points.slice(-30) : points;
  return slice.map((p) => p[key] || 0);
};

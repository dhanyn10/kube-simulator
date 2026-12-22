import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary, SystemMonitorClusterTotals } from './systemMonitorTypes';

export const formatSimulatedTime = (metrics: Record<string, SimulationMetricPoint[]>): string => {
  const firstDeploymentMetrics = Object.values(metrics)[0];
  const lastPoint = firstDeploymentMetrics?.at(-1);
  if (!lastPoint || typeof lastPoint.minuteIndex !== 'number') {
    return '00:00';
  }
  const minute = ((lastPoint.minuteIndex % 1440) + 1440) % 1440;
  const hh = String(Math.floor(minute / 60)).padStart(2, '0');
  const mm = String(minute % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

export const computeClusterTotals = (
  deployments: DeploymentSummary[],
  metrics: Record<string, SimulationMetricPoint[]>
): SystemMonitorClusterTotals => {
  let cpuUsed = 0;
  let cpuLimit = 0;
  let memMb = 0;
  let memLimitMb = 0;
  let totalPods = 0;
  let readyPods = 0;
  let totalTrafficRpm = 0;
  let throttledCount = 0;

  deployments.forEach((dep) => {
    const points = metrics[dep.id] || [];
    const last = points.at(-1);
    const replicas = dep.replicas || 1;
    totalPods += replicas;
    const ready = typeof dep.readyReplicas === 'number' ? dep.readyReplicas : replicas;
    readyPods += Math.min(replicas, Math.max(0, ready));

    if (last) {
      cpuUsed += (last.cpuValue || 0) * replicas;
      cpuLimit += (last.cpuLimit || 1000) * replicas;
      memMb += (last.memoryValue || 0) * replicas;
      memLimitMb += (last.memoryLimit || 1024) * replicas;
      totalTrafficRpm += last.trafficRpm || 0;
      if (last.isThrottled || last.isOOM) {
        throttledCount += replicas;
      }
    }
  });

  const cpuPercent = cpuLimit > 0 ? Math.round((cpuUsed / cpuLimit) * 100) : 0;
  const memoryPercent = memLimitMb > 0 ? Math.round((memMb / memLimitMb) * 100) : 0;
  const errorRate = totalPods > 0 ? Math.round((throttledCount / totalPods) * 100) : 0;

  return {
    cpuPercent,
    cpuUsed,
    cpuLimit,
    memoryMb: memMb,
    memoryLimitMb: memLimitMb,
    memoryPercent,
    totalPods,
    readyPods,
    totalTrafficRpm,
    errorRate,
  };
};

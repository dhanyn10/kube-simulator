import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary } from './types';

export interface PersistedMetricHistory {
  runId: string;
  metrics: Record<string, SimulationMetricPoint[]>;
  deployments: DeploymentSummary[];
  pointCount: number;
  total: number;
  hasMore: boolean;
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;

const numberOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const toMetricPoint = (raw: Record<string, unknown>): SimulationMetricPoint => ({
  cpuPercent: numberOr(raw.cpuPercent, 0),
  memoryPercent: numberOr(raw.memoryPercent, 0),
  cpuValue: numberOr(raw.cpuValue, 0),
  memoryValue: numberOr(raw.memoryValue, 0),
  cpuRequest: numberOr(raw.cpuRequest, 0),
  memoryRequest: numberOr(raw.memoryRequest, 0),
  cpuLimit: numberOr(raw.cpuLimit, 0),
  memoryLimit: numberOr(raw.memoryLimit, 0),
  isThrottled: raw.isThrottled === true,
  isOOM: raw.isOOM === true,
  trafficRpm: numberOr(raw.trafficRpm, 0),
  latencyMs: numberOr(raw.latencyMs, 0),
  replicas: numberOr(raw.replicas, 1),
  minuteIndex: numberOr(raw.minuteIndex, 0),
  tickIndex: numberOr(raw.tickIndex, 0),
  timestamp: numberOr(raw.timestamp, 0),
});

const sortPoints = (points: SimulationMetricPoint[]): SimulationMetricPoint[] =>
  [...points].sort((a, b) => {
    const tickDiff = (a.tickIndex ?? 0) - (b.tickIndex ?? 0);
    if (tickDiff !== 0) return tickDiff;
    return (a.timestamp ?? 0) - (b.timestamp ?? 0);
  });

const buildDeploymentSummary = (
  workloadId: string,
  points: SimulationMetricPoint[]
): DeploymentSummary => {
  const latest = points.at(-1);
  const replicas = Math.max(1, Math.round(latest?.replicas ?? 1));
  return {
    id: workloadId,
    label: workloadId,
    replicas,
    readyReplicas: replicas,
  };
};

/**
 * Parses a raw metric-history query response into chart-ready metrics grouped
 * by workload, synthesizing deployment summaries for the persisted run.
 */
export const parsePersistedHistoryResult = (json: string): PersistedMetricHistory | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  const record = asRecord(parsed);
  if (!record || typeof record.error === 'string') return null;

  const runId = typeof record.runId === 'string' ? record.runId : '';
  if (!runId || !Array.isArray(record.points) || record.points.length === 0) {
    return null;
  }

  const grouped = new Map<string, SimulationMetricPoint[]>();
  let pointCount = 0;
  for (const entry of record.points) {
    const raw = asRecord(entry);
    if (!raw || typeof raw.workloadId !== 'string' || raw.workloadId.length === 0) {
      continue;
    }
    const list = grouped.get(raw.workloadId) ?? [];
    list.push(toMetricPoint(raw));
    grouped.set(raw.workloadId, list);
    pointCount += 1;
  }
  if (pointCount === 0) return null;

  const metrics: Record<string, SimulationMetricPoint[]> = {};
  const deployments: DeploymentSummary[] = [];
  for (const workloadId of Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b))) {
    const sorted = sortPoints(grouped.get(workloadId) ?? []);
    metrics[workloadId] = sorted;
    deployments.push(buildDeploymentSummary(workloadId, sorted));
  }

  const total = numberOr(record.total, pointCount);
  return {
    runId,
    metrics,
    deployments,
    pointCount,
    total,
    hasMore: record.hasMore === true || total > pointCount,
  };
};

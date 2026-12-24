import type { SimulationMetricPoint } from '@/store/types';
import { getBackendGateway } from '@/gateway';
import { safeRandom } from '@/lib/utils';

export const METRIC_HISTORY_FLUSH_INTERVAL_MS = 1000;
const MAX_BUFFERED_POINTS = 600;

export interface MetricHistoryRecord {
  workloadId: string;
  tickIndex: number;
  minuteIndex: number;
  timestamp: number;
  cpuPercent: number;
  memoryPercent: number;
  cpuValue: number;
  memoryValue: number;
  cpuRequest: number;
  memoryRequest: number;
  cpuLimit: number;
  memoryLimit: number;
  isThrottled: boolean;
  isOOM: boolean;
  trafficRpm: number;
  latencyMs: number;
  replicas: number;
}

let runSequence = 0;
const createRunId = (): string => {
  runSequence += 1;
  return `run-${Date.now().toString(36)}-${runSequence.toString(36)}-${safeRandom().toString(36).slice(2, 10)}`;
};

let currentRunId = createRunId();
let lastCapturedTick = new Map<string, number>();
let pendingPoints: MetricHistoryRecord[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let persistedHistorySuppressed = false;

const clearFlushTimer = (): void => {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
};

const scheduleFlush = (): void => {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushMetricHistory();
  }, METRIC_HISTORY_FLUSH_INTERVAL_MS);
};

const toRecord = (
  workloadId: string,
  point: SimulationMetricPoint
): MetricHistoryRecord => ({
  workloadId,
  tickIndex: point.tickIndex ?? 0,
  minuteIndex: point.minuteIndex ?? 0,
  timestamp: point.timestamp ?? Date.now(),
  cpuPercent: point.cpuPercent,
  memoryPercent: point.memoryPercent,
  cpuValue: point.cpuValue,
  memoryValue: point.memoryValue,
  cpuRequest: point.cpuRequest ?? 0,
  memoryRequest: point.memoryRequest ?? 0,
  cpuLimit: point.cpuLimit,
  memoryLimit: point.memoryLimit,
  isThrottled: point.isThrottled,
  isOOM: point.isOOM,
  trafficRpm: point.trafficRpm ?? 0,
  latencyMs: point.latencyMs ?? 0,
  replicas: point.replicas ?? 1,
});

/**
 * Buffers the latest metric point of each workload when its tick advances.
 * Only points carrying a numeric tickIndex are recorded so idle snapshots and
 * UI-only metric fixtures cannot pollute persisted history.
 */
export const captureMetricHistory = (
  metrics: Record<string, SimulationMetricPoint[]>,
): void => {
  let captured = false;
  for (const [workloadId, points] of Object.entries(metrics)) {
    const last = points?.at(-1);
    if (!last || typeof last.tickIndex !== 'number') continue;
    const previousTick = lastCapturedTick.get(workloadId);
    if (previousTick !== undefined && last.tickIndex <= previousTick) continue;
    lastCapturedTick.set(workloadId, last.tickIndex);
    pendingPoints.push(toRecord(workloadId, last));
    captured = true;
  }
  if (!captured) return;
  persistedHistorySuppressed = false;
  if (pendingPoints.length >= MAX_BUFFERED_POINTS) {
    void flushMetricHistory();
    return;
  }
  scheduleFlush();
};

/**
 * Sends buffered points as one compact IPC batch. The backend enqueues it and
 * commits asynchronously, so this never waits on disk.
 */
export const flushMetricHistory = async (): Promise<boolean> => {
  clearFlushTimer();
  if (pendingPoints.length === 0) return true;
  const batch = pendingPoints;
  pendingPoints = [];
  try {
    return await getBackendGateway().recordSimulationMetricBatch(
      JSON.stringify({ runId: currentRunId, points: batch })
    );
  } catch {
    return false;
  }
};

/** Flushes the frontend buffer then asks the backend queue to commit. */
export const flushSimulationMetricHistory = async (): Promise<boolean> => {
  const sent = await flushMetricHistory();
  try {
    const flushed = await getBackendGateway().flushSimulationMetricHistory();
    return sent && flushed;
  } catch {
    return false;
  }
};

/** Starts a fresh history run; a new simulation run gets its own runId. */
export const beginSimulationMetricRun = (): void => {
  if (pendingPoints.length > 0) {
    void flushMetricHistory();
  }
  currentRunId = createRunId();
  lastCapturedTick = new Map();
  persistedHistorySuppressed = false;
};

/** Discards buffered points and rotates the run id without persisting pending data. */
export const discardSimulationMetricSession = (): void => {
  clearFlushTimer();
  currentRunId = createRunId();
  lastCapturedTick = new Map();
  pendingPoints = [];
};

/** Prevents saved metric history from loading until a new run captures data. */
export const suppressPersistedMetricHistory = (): void => {
  persistedHistorySuppressed = true;
};

/** Returns whether saved history auto-loading is currently suppressed. */
export const isPersistedMetricHistorySuppressed = (): boolean =>
  persistedHistorySuppressed;

/** Test helper to isolate recorder state between cases. */
export const resetMetricHistoryRecorder = (): void => {
  discardSimulationMetricSession();
  persistedHistorySuppressed = false;
};

/** Test/debug helper returning the active run identifier. */
export const getCurrentMetricRunId = (): string => currentRunId;

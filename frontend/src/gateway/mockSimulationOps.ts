import type { MockGatewayContext } from './mockGatewayContext';
import { queryMockMetricHistory } from './mockMetricHistoryQuery';

export interface MockSimulationState {
  snapshot: string;
  speed: number;
  isSimulating: boolean;
  isPaused: boolean;
  metricHistory: Array<Record<string, any>>;
}

export function createMockSimulationState(): MockSimulationState {
  return { snapshot: '{}', speed: 1, isSimulating: false, isPaused: false, metricHistory: [] };
}

function startSimulation(
  state: MockSimulationState,
  ctx: Pick<MockGatewayContext, 'emitEvent'>,
  speed: number = 1
): Promise<boolean> {
  state.isSimulating = true;
  state.isPaused = false;
  state.speed = speed > 0 ? speed : 1;
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: true, isPaused: false, speed: state.speed }));
  return Promise.resolve(true);
}

function pauseSimulation(
  state: MockSimulationState,
  ctx: Pick<MockGatewayContext, 'emitEvent'>
): Promise<boolean> {
  state.isPaused = true;
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: state.isSimulating, isPaused: true, speed: state.speed }));
  return Promise.resolve(true);
}

function resumeSimulation(
  state: MockSimulationState,
  ctx: Pick<MockGatewayContext, 'emitEvent'>
): Promise<boolean> {
  state.isPaused = false;
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: state.isSimulating, isPaused: false, speed: state.speed }));
  return Promise.resolve(true);
}

function stopSimulation(
  state: MockSimulationState,
  ctx: Pick<MockGatewayContext, 'emitEvent'>
): Promise<boolean> {
  state.isSimulating = false;
  state.isPaused = false;
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: false, isPaused: false, speed: state.speed }));
  return Promise.resolve(true);
}

function setSimulationSpeed(
  state: MockSimulationState,
  ctx: Pick<MockGatewayContext, 'emitEvent'>,
  speed: number
): Promise<boolean> {
  state.speed = speed > 0 ? speed : 1;
  ctx.emitEvent('simulation-speed-change', state.speed);
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: state.isSimulating, isPaused: state.isPaused, speed: state.speed }));
  return Promise.resolve(true);
}

function broadcastSimulationSnapshot(
  state: MockSimulationState,
  ctx: Pick<MockGatewayContext, 'emitEvent'>,
  snapshotJson: string
): Promise<boolean> {
  state.snapshot = snapshotJson || '{}';
  ctx.emitEvent('simulation-snapshot-updated', state.snapshot);
  return Promise.resolve(true);
}

function getSimulationSnapshot(state: MockSimulationState): Promise<string> {
  return Promise.resolve(state.snapshot);
}

const metricPointKey = (runId: string, point: Record<string, any>): string =>
  `${runId}|${String(point.workloadId ?? '')}|${String(point.tickIndex ?? '')}`;

function recordSimulationMetricBatch(
  state: MockSimulationState,
  batchJson: string
): Promise<boolean> {
  try {
    const batch = JSON.parse(batchJson);
    const runId = typeof batch?.runId === 'string' ? batch.runId : '';
    if (!runId || !Array.isArray(batch.points)) return Promise.resolve(false);
    const existing = new Set(
      state.metricHistory
        .filter((p) => p.runId === runId)
        .map((p) => metricPointKey(runId, p))
    );
    for (const rawPoint of batch.points) {
      if (!rawPoint || typeof rawPoint.workloadId !== 'string') continue;
      if (typeof rawPoint.tickIndex !== 'number' || rawPoint.tickIndex < 0) continue;
      const point = { ...rawPoint, runId };
      const key = metricPointKey(runId, point);
      if (existing.has(key)) continue;
      existing.add(key);
      state.metricHistory.push(point);
    }
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

function flushSimulationMetricHistory(): Promise<boolean> {
  return Promise.resolve(true);
}

function getSimulationMetricHistory(
  state: MockSimulationState,
  runId: string,
  limit?: number
): Promise<string> {
  const filtered = state.metricHistory.filter((point) => point.runId === runId);
  const bounded = typeof limit === 'number' && limit > 0 ? filtered.slice(0, limit) : filtered;
  return Promise.resolve(JSON.stringify(bounded));
}

function querySimulationMetricHistory(
  state: MockSimulationState,
  queryJson: string
): Promise<string> {
  return Promise.resolve(queryMockMetricHistory(state, queryJson));
}

function clearSimulationMetricHistory(state: MockSimulationState): Promise<boolean> {
  state.metricHistory = [];
  return Promise.resolve(true);
}

export const mockSimulationOps = {
  startSimulation,
  pauseSimulation,
  resumeSimulation,
  stopSimulation,
  setSimulationSpeed,
  broadcastSimulationSnapshot,
  getSimulationSnapshot,
  recordSimulationMetricBatch,
  flushSimulationMetricHistory,
  getSimulationMetricHistory,
  querySimulationMetricHistory,
  clearSimulationMetricHistory,
};

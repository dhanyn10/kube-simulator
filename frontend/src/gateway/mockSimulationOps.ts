import type { MockGatewayContext } from './mockGatewayContext';

export interface MockSimulationState {
  snapshot: string;
  speed: number;
  isSimulating: boolean;
  isPaused: boolean;
}

export function createMockSimulationState(): MockSimulationState {
  return { snapshot: '{}', speed: 1, isSimulating: false, isPaused: false };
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

export const mockSimulationOps = {
  startSimulation,
  pauseSimulation,
  resumeSimulation,
  stopSimulation,
  setSimulationSpeed,
  broadcastSimulationSnapshot,
  getSimulationSnapshot,
};

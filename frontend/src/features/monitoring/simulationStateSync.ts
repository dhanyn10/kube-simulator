import type { FlowState } from '@/store/types';
import type { SimulationSpeed } from './systemMonitorTypes';

/** Normalized simulation state emitted by the main window, broker, or detached controls. */
export interface SimulationStateUpdate {
  isSimulating?: boolean;
  isPaused?: boolean;
  speed?: SimulationSpeed;
  canStart?: boolean;
}

/** Minimal state snapshot compared across store updates to keep the broker in sync. */
export interface SimulationStateSnapshot {
  isSimulating: boolean;
  isPaused: boolean;
  simulationSpeed: SimulationSpeed;
}

/** Broker operations used to mirror the store state into the Go simulation service. */
interface BrokerSimulationGateway {
  startSimulation(speed?: number): Promise<boolean>;
  pauseSimulation(): Promise<boolean>;
  stopSimulation(): Promise<boolean>;
  setSimulationSpeed(speed: number): Promise<boolean>;
}

/**
 * Accepts only the supported UI playback speeds so external payloads cannot
 * inject arbitrary numbers into the strongly typed store field.
 */
export const normalizeSimulationSpeed = (value: unknown): SimulationSpeed | undefined => {
  if (value === 1 || value === 5 || value === 10) return value;
  return undefined;
};

const parseObjectState = (record: Record<string, unknown>): SimulationStateUpdate | null => {
  const hasSimulating = typeof record.isSimulating === 'boolean';
  const hasPaused = typeof record.isPaused === 'boolean';
  const hasCanStart = typeof record.canStart === 'boolean';
  const speed = normalizeSimulationSpeed(record.speed);
  if (!hasSimulating && !hasPaused && !hasCanStart && speed === undefined) return null;

  const update: SimulationStateUpdate = {};
  if (hasCanStart) update.canStart = Boolean(record.canStart);
  if (hasPaused && record.isPaused === true) {
    // The Go broker keeps its own IsSimulating true while paused; the UI treats
    // paused and simulating as mutually exclusive states.
    update.isPaused = true;
    update.isSimulating = false;
  } else if (hasPaused) {
    update.isPaused = false;
    update.isSimulating = hasSimulating ? Boolean(record.isSimulating) : true;
  } else if (hasSimulating) {
    update.isSimulating = Boolean(record.isSimulating);
    if (record.isSimulating === true) update.isPaused = false;
  }
  if (speed !== undefined) update.speed = speed;
  return update;
};

/**
 * Parses the different transport shapes for simulation state: a JSON string
 * from broker events, an object from BroadcastChannel, or a raw speed number.
 */
export const parseSimulationStateEvent = (raw: unknown): SimulationStateUpdate | null => {
  if (typeof raw === 'number') {
    const speed = normalizeSimulationSpeed(raw);
    return speed === undefined ? null : { speed };
  }

  let payload = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;
  return parseObjectState(payload as Record<string, unknown>);
};

const applySpeedUpdate = (update: SimulationStateUpdate, getState: () => FlowState): void => {
  if (update.speed === undefined) return;
  if (getState().simulationSpeed !== update.speed) {
    getState().setSimulationSpeed(update.speed);
  }
};

/**
 * Applies an external simulation state update through the regular store actions,
 * keeping the simulation runtime rules intact. Actions run only when the target
 * state differs from the current store state, so broker echoes are no-ops.
 */
export const applySimulationStateUpdate = (
  update: SimulationStateUpdate,
  getState: () => FlowState
): void => {
  if (update.isPaused === true) {
    const current = getState();
    if (!current.isPaused || current.isSimulating) current.pauseSimulation();
    applySpeedUpdate(update, getState);
    return;
  }

  if (update.isSimulating === true) {
    applySpeedUpdate(update, getState);
    const current = getState();
    if (!current.isSimulating || current.isPaused) current.startSimulation();
    return;
  }

  if (update.isSimulating === false) {
    const current = getState();
    if (current.isSimulating || current.isPaused) current.stopSimulation();
    applySpeedUpdate(update, getState);
    return;
  }

  applySpeedUpdate(update, getState);
};

/**
 * Mirrors main-window store transitions into the Go broker. Pause/stop keep the
 * broker's cached speed, while starts and live speed changes update it directly.
 */
export const syncBrokerSimulationState = (
  gw: BrokerSimulationGateway,
  prev: SimulationStateSnapshot,
  next: SimulationStateSnapshot
): void => {
  const speedChanged = next.simulationSpeed !== prev.simulationSpeed;
  const wasRunning = prev.isSimulating && !prev.isPaused;

  if (next.isPaused && !next.isSimulating) {
    if (!prev.isPaused || prev.isSimulating) void gw.pauseSimulation();
    if (speedChanged) void gw.setSimulationSpeed(next.simulationSpeed);
    return;
  }

  if (next.isSimulating && !next.isPaused) {
    if (!wasRunning) {
      void gw.startSimulation(next.simulationSpeed);
    } else if (speedChanged) {
      void gw.setSimulationSpeed(next.simulationSpeed);
    }
    return;
  }

  if (prev.isSimulating || prev.isPaused) void gw.stopSimulation();
  if (speedChanged) void gw.setSimulationSpeed(next.simulationSpeed);
};

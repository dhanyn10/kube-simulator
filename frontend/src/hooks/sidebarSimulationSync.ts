import type { FlowState } from '@/store/types';
import { handleSimulationControl } from '@/features/monitoring/simulationControlHelpers';

export interface SimulationSyncState {
  isSimulating?: boolean;
  isPaused?: boolean;
  simulationSpeed?: 1 | 5 | 10;
  savedResourceLimits?: FlowState['savedResourceLimits'];
}

/** Picks simulation fields that detached Traffic Profile windows need for playback controls. */
export const pickSimulationSyncState = (store: FlowState): SimulationSyncState => ({
  isSimulating: store.isSimulating,
  isPaused: store.isPaused,
  simulationSpeed: store.simulationSpeed,
  savedResourceLimits: store.savedResourceLimits,
});

/** Builds a store update from the simulation fields present in a STATE_UPDATE message. */
export const extractSimulationSyncState = (state: SimulationSyncState): SimulationSyncState => {
  const updates: SimulationSyncState = {};
  if (state.isSimulating !== undefined) updates.isSimulating = state.isSimulating;
  if (state.isPaused !== undefined) updates.isPaused = state.isPaused;
  if (state.simulationSpeed !== undefined) updates.simulationSpeed = state.simulationSpeed;
  if (state.savedResourceLimits !== undefined) updates.savedResourceLimits = state.savedResourceLimits;
  return updates;
};

/** Applies a SIMULATION_CONTROL command sent by a detached Traffic Profile window. */
export const applySimulationControlMessage = (
  msg: { action?: string; speed?: number },
  getState: () => FlowState
): boolean => {
  if (!msg.action) return false;
  handleSimulationControl({ action: msg.action, speed: msg.speed }, getState);
  return true;
};

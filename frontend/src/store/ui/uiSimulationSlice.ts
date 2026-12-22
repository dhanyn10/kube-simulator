/** Simulation state and actions exposed through the public UI slice contract. */

import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import type { UiSimulationSlice } from './uiSimulationSliceTypes';
import {
  pauseSimulationRuntime,
  setSimulationSpeedRuntime,
  startSimulationRuntime,
  stopSimulationRuntime,
} from '@/features/simulation/simulationRuntime';

export type { UiSimulationSlice } from './uiSimulationSliceTypes';

/** Wires simulation state and actions to the runtime without changing store shape. */
export const createUiSimulationSlice: StateCreator<FlowState, [], [], UiSimulationSlice> = (set, get) => ({
  isSimulating: false,
  isPaused: false,
  simulationSpeed: 1,
  activeSimulationEdges: [],
  simulationMetrics: {},

  startSimulation: (internetNodeIds) => {
    startSimulationRuntime(internetNodeIds, set, get);
  },
  pauseSimulation: () => {
    pauseSimulationRuntime(set);
  },
  stopSimulation: () => {
    stopSimulationRuntime(get().nodes, set, get);
  },
  setSimulationSpeed: (speed) => {
    setSimulationSpeedRuntime(speed, set, get);
  },
});

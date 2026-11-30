import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import type { UiSlice } from './uiSliceTypes';
import {
  pauseSimulationRuntime,
  setSimulationSpeedRuntime,
  startSimulationRuntime,
  stopSimulationRuntime,
} from './simulationRuntime';

/** Simulation-owned portion of the public UiSlice contract. */
export type UiSimulationSlice = Pick<
  UiSlice,
  | 'isSimulating'
  | 'isPaused'
  | 'simulationSpeed'
  | 'activeSimulationEdges'
  | 'simulationMetrics'
  | 'startSimulation'
  | 'pauseSimulation'
  | 'stopSimulation'
  | 'setSimulationSpeed'
>;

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

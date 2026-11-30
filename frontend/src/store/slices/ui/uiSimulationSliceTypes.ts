import type { SimulationMetricPoint } from '@/types';

/** Simulation-owned state and actions, composed into the public UiSlice. */
export interface UiSimulationSlice {
  isSimulating: boolean;
  isPaused: boolean;
  simulationSpeed: 1 | 5 | 10;
  activeSimulationEdges: string[];
  simulationMetrics: Record<string, SimulationMetricPoint[]>;
  startSimulation: (internetNodeIds?: string[]) => void;
  pauseSimulation: () => void;
  stopSimulation: () => void;
  setSimulationSpeed: (speed: 1 | 5 | 10) => void;
}

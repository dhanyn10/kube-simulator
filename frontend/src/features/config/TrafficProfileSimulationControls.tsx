import { useMemo } from 'react';
import { useFlowStore } from '@/store';
import { validateHpaTargets } from '@/features/simulation/simulationManager';
import { SimulationControls } from '@/features/ui/SimulationControls';

export interface TrafficProfileSimulationActions {
  readonly startSimulation: () => void;
  readonly pauseSimulation: () => void;
  readonly stopSimulation: () => void;
  readonly setSimulationSpeed: (speed: 1 | 5 | 10) => void;
}

interface TrafficProfileSimulationControlsProps {
  readonly colorMode: 'dark' | 'light';
  readonly actions?: TrafficProfileSimulationActions;
}

/**
 * Simulation playback controls embedded in the Traffic Profile frame. Mirrors the
 * main-window control layout and uses bridge actions when hosted in a detached window.
 */
export const TrafficProfileSimulationControls = ({
  colorMode,
  actions,
}: TrafficProfileSimulationControlsProps) => {
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const isPaused = useFlowStore((state) => state.isPaused);
  const simulationSpeed = useFlowStore((state) => state.simulationSpeed);
  const storeStartSimulation = useFlowStore((state) => state.startSimulation);
  const storePauseSimulation = useFlowStore((state) => state.pauseSimulation);
  const storeStopSimulation = useFlowStore((state) => state.stopSimulation);
  const storeSetSimulationSpeed = useFlowStore((state) => state.setSimulationSpeed);

  const hasInternet = useMemo(
    () => nodes.some((node) => node.type === 'Internet'),
    [nodes]
  );
  const hasHpaValidationError = useMemo(
    () => !validateHpaTargets(nodes, edges, savedResourceLimits),
    [nodes, edges, savedResourceLimits]
  );

  return (
    <div data-testid="traffic-profile-simulation-controls">
      <SimulationControls
        isSimulating={isSimulating}
        isPaused={isPaused}
        startSimulation={actions?.startSimulation ?? storeStartSimulation}
        stopSimulation={actions?.stopSimulation ?? storeStopSimulation}
        pauseSimulation={actions?.pauseSimulation ?? storePauseSimulation}
        simulationSpeed={simulationSpeed}
        setSimulationSpeed={actions?.setSimulationSpeed ?? storeSetSimulationSpeed}
        hasInternet={hasInternet}
        hasHpaValidationError={hasHpaValidationError}
        colorMode={colorMode}
        canStart={hasInternet}
      />
    </div>
  );
};

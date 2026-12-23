import { SimulationControls } from '@/features/ui/SimulationControls';
import { useTrafficProfileSimulationControls } from './useTrafficProfileSimulationControls';

interface TrafficProfileSimulationControlsProps {
  readonly detached: boolean;
}

/**
 * Simulation playback controls shown in the Traffic Profile frame header.
 * Reuses the main-window SimulationControls layout in both attached and detached modes.
 */
export const TrafficProfileSimulationControls = ({
  detached,
}: TrafficProfileSimulationControlsProps) => {
  const controlProps = useTrafficProfileSimulationControls(detached);
  return (
    <div className="wails-no-drag flex items-center" data-testid="traffic-profile-simulation-controls">
      <SimulationControls
        {...controlProps}
        containerId="traffic-profile-simulation-controls-inner"
      />
    </div>
  );
};

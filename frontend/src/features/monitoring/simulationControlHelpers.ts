import { FlowState } from '@/store/types';
import {
  applySimulationStateUpdate,
  normalizeSimulationSpeed,
  type SimulationStateUpdate,
} from './simulationStateSync';

const resolveControlUpdate = (
  action: string,
  speed: number | undefined
): SimulationStateUpdate | null => {
  const normalizedSpeed = normalizeSimulationSpeed(speed);

  if (action === 'start' || action === 'resume') {
    return {
      isSimulating: true,
      isPaused: false,
      ...(normalizedSpeed === undefined ? {} : { speed: normalizedSpeed }),
    };
  }
  if (action === 'pause') {
    return { isSimulating: false, isPaused: true };
  }
  if (action === 'stop') {
    return { isSimulating: false, isPaused: false };
  }
  if (action === 'speed' && normalizedSpeed !== undefined) {
    return { speed: normalizedSpeed };
  }
  return null;
};

/**
 * Handles incoming simulation control commands from detached monitoring windows.
 */
export const handleSimulationControl = (
  data: { action: string; speed?: number },
  getState: () => FlowState
) => {
  const update = resolveControlUpdate(data.action, data.speed);
  if (update) applySimulationStateUpdate(update, getState);
};

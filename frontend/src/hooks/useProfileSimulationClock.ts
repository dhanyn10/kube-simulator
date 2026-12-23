import { useSyncExternalStore } from 'react';
import {
  getProfileSimulationClock,
  subscribeProfileSimulationClock,
} from '@/store/simulationClock';

export interface ProfileSimulationClockValues {
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly currentTraffic?: number;
}

/**
 * Resolves the simulation clock/traffic for the Traffic Profile modal.
 * Attached mode reads node data; detached mode reads the lightweight clock store
 * fed by the main window, falling back to the snapshot node data.
 */
export const useProfileSimulationClock = (
  detached: boolean,
  selectedNode: any,
): ProfileSimulationClockValues => {
  const clock = useSyncExternalStore(
    subscribeProfileSimulationClock,
    getProfileSimulationClock,
    getProfileSimulationClock,
  );
  const nodeData = selectedNode?.data ?? {};
  const hasMatchingClock =
    detached && Boolean(selectedNode?.id) && clock.nodeId === String(selectedNode.id);

  if (!hasMatchingClock) {
    return {
      currentHourIndex: nodeData.currentHourIndex,
      currentMinuteIndex: nodeData.currentMinuteIndex,
      currentTraffic: nodeData.currentTraffic,
    };
  }

  return {
    currentHourIndex: clock.currentHourIndex ?? nodeData.currentHourIndex,
    currentMinuteIndex: clock.currentMinuteIndex ?? nodeData.currentMinuteIndex,
    currentTraffic: clock.currentTraffic ?? nodeData.currentTraffic,
  };
};

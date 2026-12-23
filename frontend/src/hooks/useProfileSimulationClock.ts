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
 * Resolves the simulation clock/traffic for the Traffic Profile modal from the
 * lightweight clock store (fed by the main window for attached views and by
 * BroadcastChannel updates for detached windows), falling back to node data.
 */
export const useProfileSimulationClock = (
  _detached: boolean,
  selectedNode: any,
): ProfileSimulationClockValues => {
  const clock = useSyncExternalStore(
    subscribeProfileSimulationClock,
    getProfileSimulationClock,
    getProfileSimulationClock,
  );
  const nodeData = selectedNode?.data ?? {};
  const hasMatchingClock =
    Boolean(selectedNode?.id) && clock.nodeId === String(selectedNode.id);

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

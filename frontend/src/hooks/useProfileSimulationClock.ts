import { useSyncExternalStore } from 'react';
import {
  getProfileSimulationClock,
  subscribeProfileSimulationClock,
} from '@/store/simulationClock';
import { useNodeRuntime } from './useNodeRuntime';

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
  const runtime = useNodeRuntime(selectedNode?.id);
  const hasMatchingClock =
    Boolean(selectedNode?.id) && clock.nodeId === String(selectedNode.id);

  if (!hasMatchingClock) {
    return {
      currentHourIndex: runtime?.currentHourIndex ?? nodeData.currentHourIndex,
      currentMinuteIndex: runtime?.currentMinuteIndex ?? nodeData.currentMinuteIndex,
      currentTraffic: runtime?.currentTraffic ?? nodeData.currentTraffic,
    };
  }

  return {
    currentHourIndex: clock.currentHourIndex ?? runtime?.currentHourIndex ?? nodeData.currentHourIndex,
    currentMinuteIndex: clock.currentMinuteIndex ?? runtime?.currentMinuteIndex ?? nodeData.currentMinuteIndex,
    currentTraffic: clock.currentTraffic ?? runtime?.currentTraffic ?? nodeData.currentTraffic,
  };
};

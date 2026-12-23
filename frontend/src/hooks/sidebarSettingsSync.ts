import { useFlowStore } from '@/store';
import { resetProfileSimulationClock } from '@/store/simulationClock';
import { sendStateToWindow, type BackendGateway, type StoreState } from './sidebarStateSync';
import {
  createProfileClockPublisher,
  createSimulationStateBroadcaster,
  resolveProfileClock,
} from './sidebarSimulationSync';

/**
 * Tracks the last broadcasted selecting state so we only broadcast real changes.
 * Also feeds the lightweight profile clock store for attached Traffic Profile views
 * and broadcasts throttled simulation state to detached windows.
 */
export const createSettingsSyncSubscriber = (channel: BroadcastChannel, gw: BackendGateway) => {
  const initialState = useFlowStore.getState();
  const initialActive =
    initialState.isInternetProfileModalOpen || initialState.isInternetProfileModalDetached;
  const initialClock = initialActive ? resolveProfileClock(initialState) : null;
  const prev = {
    configuringNodeId: initialState.configuringNodeId,
    configuringEdgeId: initialState.configuringEdgeId,
    internetProfileTargetId: initialState.internetProfileTargetId,
    isInternetProfileModalOpen: initialState.isInternetProfileModalOpen,
    isInternetProfileModalDetached: initialState.isInternetProfileModalDetached,
    isSimulating: initialState.isSimulating,
    isPaused: initialState.isPaused,
    simulationSpeed: initialState.simulationSpeed,
    clockNodeId: initialClock?.nodeId,
    clockHour: initialClock?.currentHourIndex,
    clockMinute: initialClock?.currentMinuteIndex,
    clockTraffic: initialClock?.currentTraffic,
  };
  const broadcastSimulationState = createSimulationStateBroadcaster(
    channel,
    () => useFlowStore.getState()
  );
  const publishLocalClock = createProfileClockPublisher();

  return (state: StoreState) => {
    const settingsChanged = state.configuringNodeId !== prev.configuringNodeId || state.configuringEdgeId !== prev.configuringEdgeId;
    if (settingsChanged) {
      prev.configuringNodeId = state.configuringNodeId;
      prev.configuringEdgeId = state.configuringEdgeId;
      if (state.isRightSidebarDetached) {
        // Broadcast so the detached right window switches to the Settings tab.
        sendStateToWindow(channel, state);
        gw.emitEvent('sidebar-settings-selected', state.configuringNodeId, state.configuringEdgeId);
      }
    }

    const profileActive = Boolean(state.isInternetProfileModalOpen || state.isInternetProfileModalDetached);
    const attachedActive = Boolean(state.isInternetProfileModalOpen && !state.isInternetProfileModalDetached);
    const profileOpened =
      state.isInternetProfileModalOpen !== prev.isInternetProfileModalOpen ||
      state.isInternetProfileModalDetached !== prev.isInternetProfileModalDetached;
    const clock = profileActive ? resolveProfileClock(state) : null;
    const nodeChanged = (clock?.nodeId ?? null) !== (prev.clockNodeId ?? null);
    const clockChanged =
      nodeChanged ||
      clock?.currentHourIndex !== prev.clockHour ||
      clock?.currentMinuteIndex !== prev.clockMinute ||
      clock?.currentTraffic !== prev.clockTraffic;
    const simulationChanged =
      state.isSimulating !== prev.isSimulating ||
      state.isPaused !== prev.isPaused ||
      state.simulationSpeed !== prev.simulationSpeed;

    if (clockChanged || profileOpened) {
      prev.clockNodeId = clock?.nodeId;
      prev.clockHour = clock?.currentHourIndex;
      prev.clockMinute = clock?.currentMinuteIndex;
      prev.clockTraffic = clock?.currentTraffic;
    }
    if (simulationChanged) {
      prev.isSimulating = state.isSimulating;
      prev.isPaused = state.isPaused;
      prev.simulationSpeed = state.simulationSpeed;
    }

    if (profileActive) {
      if (attachedActive && (clockChanged || profileOpened)) {
        publishLocalClock(clock, profileOpened || nodeChanged);
      }
      if (state.isInternetProfileModalDetached && (clockChanged || simulationChanged || profileOpened)) {
        broadcastSimulationState(state, clock, simulationChanged || profileOpened);
      }
    } else if (profileOpened) {
      resetProfileSimulationClock();
    }

    const trafficProfileChanged =
      state.internetProfileTargetId !== prev.internetProfileTargetId ||
      state.isInternetProfileModalDetached !== prev.isInternetProfileModalDetached;
    if (trafficProfileChanged) {
      const wasDetached = prev.isInternetProfileModalDetached;
      prev.internetProfileTargetId = state.internetProfileTargetId;
      prev.isInternetProfileModalDetached = state.isInternetProfileModalDetached;
      if (state.isInternetProfileModalDetached || wasDetached) {
        sendStateToWindow(channel, state);
      }
    }

    prev.isInternetProfileModalOpen = state.isInternetProfileModalOpen;
  };
};

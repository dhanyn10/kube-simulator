import { useFlowStore } from '@/store';
import { resetProfileSimulationClock } from '@/store/simulationClock';
import { sendStateToWindow, type BackendGateway, type StoreState } from './sidebarStateSync';
import {
  createProfileClockPublisher,
  createSimulationStateBroadcaster,
  resolveProfileClock,
} from './sidebarSimulationSync';

interface PreviousSyncState {
  configuringNodeId: string | null;
  configuringEdgeId: string | null;
  internetProfileTargetId: string | null;
  isInternetProfileModalOpen: boolean;
  isInternetProfileModalDetached: boolean;
  isSimulating: boolean;
  isPaused: boolean;
  simulationSpeed: number;
  clockNodeId: string | undefined;
  clockHour: number | undefined;
  clockMinute: number | undefined;
  clockTraffic: number | undefined;
}

interface ProfileSyncDependencies {
  readonly channel: BroadcastChannel;
  readonly broadcastSimulationState: ReturnType<typeof createSimulationStateBroadcaster>;
  readonly publishLocalClock: ReturnType<typeof createProfileClockPublisher>;
}

type SyncSimulationState = ReturnType<typeof createSimulationStateBroadcaster>;

const createPreviousState = (initialState: StoreState): PreviousSyncState => {
  const initialActive =
    initialState.isInternetProfileModalOpen || initialState.isInternetProfileModalDetached;
  const initialClock = initialActive ? resolveProfileClock(initialState) : null;
  return {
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
};

const emitConfigSelection = (
  state: StoreState,
  prev: PreviousSyncState,
  channel: BroadcastChannel,
  gw: BackendGateway,
) => {
  const settingsChanged =
    state.configuringNodeId !== prev.configuringNodeId ||
    state.configuringEdgeId !== prev.configuringEdgeId;
  if (!settingsChanged) return;
  prev.configuringNodeId = state.configuringNodeId;
  prev.configuringEdgeId = state.configuringEdgeId;
  if (!state.isRightSidebarDetached) return;
  // Broadcast so the detached right window switches to the Settings tab.
  sendStateToWindow(channel, state);
  gw.emitEvent('sidebar-settings-selected', state.configuringNodeId, state.configuringEdgeId);
};

const syncDetachedSimulationState = (
  state: StoreState,
  clock: ReturnType<typeof resolveProfileClock>,
  clockChanged: boolean,
  profileOpened: boolean,
  simulationChanged: boolean,
  deps: ProfileSyncDependencies,
) => {
  if (state.isInternetProfileModalDetached && (clockChanged || simulationChanged || profileOpened)) {
    deps.broadcastSimulationState(state, clock, simulationChanged || profileOpened);
  }
};

const syncProfileSimulationState = (
  state: StoreState,
  prev: PreviousSyncState,
  deps: ProfileSyncDependencies,
) => {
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
      deps.publishLocalClock(clock, profileOpened || nodeChanged);
    }
    syncDetachedSimulationState(state, clock, clockChanged, profileOpened, simulationChanged, deps);
  } else if (profileOpened) {
    resetProfileSimulationClock();
  }

  prev.isInternetProfileModalOpen = state.isInternetProfileModalOpen;
};

const syncProfileTargetState = (state: StoreState, prev: PreviousSyncState, channel: BroadcastChannel) => {
  const targetChanged = state.internetProfileTargetId !== prev.internetProfileTargetId;
  const detachedChanged = state.isInternetProfileModalDetached !== prev.isInternetProfileModalDetached;
  if (!targetChanged && !detachedChanged) return;
  const wasDetached = prev.isInternetProfileModalDetached;
  prev.internetProfileTargetId = state.internetProfileTargetId;
  prev.isInternetProfileModalDetached = state.isInternetProfileModalDetached;
  if (state.isInternetProfileModalDetached || wasDetached) {
    sendStateToWindow(channel, state);
  }
};

/**
 * Tracks the last broadcasted selecting state so we only broadcast real changes.
 * Also feeds the lightweight profile clock store for attached Traffic Profile views
 * and broadcasts throttled simulation state to detached windows.
 */
export const createSettingsSyncSubscriber = (channel: BroadcastChannel, gw: BackendGateway) => {
  const prev = createPreviousState(useFlowStore.getState());
  const broadcastSimulationState: SyncSimulationState = createSimulationStateBroadcaster(
    channel,
    () => useFlowStore.getState()
  );
  const deps: ProfileSyncDependencies = {
    channel,
    broadcastSimulationState,
    publishLocalClock: createProfileClockPublisher(),
  };

  return (state: StoreState) => {
    emitConfigSelection(state, prev, channel, gw);
    syncProfileSimulationState(state, prev, deps);
    syncProfileTargetState(state, prev, channel);
  };
};

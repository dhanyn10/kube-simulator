import { useFlowStore } from '@/store';
import { setProfileSimulationClock } from '@/store/simulationClock';
import { getNodeRuntime } from '@/domain/k8s/simulationRuntimeStore';
import { applyProfileClockWhenVisible } from './profileClockVisibility';
import type { SidebarSyncMessage } from './sidebarSyncHelpers';

type StoreState = ReturnType<typeof useFlowStore.getState>;

export interface DetachedStoreUpdates {
  colorMode?: 'dark' | 'light';
  configuringNodeId?: string | null;
  configuringEdgeId?: string | null;
  internetProfileTargetId?: string | null;
  isInternetProfileModalDetached?: boolean;
  nodes?: any[];
  edges?: any[];
  isSimulating?: boolean;
  isPaused?: boolean;
  simulationSpeed?: 1 | 5 | 10;
  activeSimulationEdges?: string[];
  savedResourceLimits?: any[];
}

/** Applies a simulation control command sent from the detached Traffic Profile window. */
export const applySimulationControl = (
  store: StoreState,
  action: SidebarSyncMessage['action'],
  speed?: number,
) => {
  if (action === 'start' || action === 'resume') {
    store.startSimulation();
  } else if (action === 'pause') {
    store.pauseSimulation();
  } else if (action === 'stop') {
    store.stopSimulation();
  } else if (action === 'speed' && (speed === 1 || speed === 5 || speed === 10)) {
    store.setSimulationSpeed(speed);
  }
};

const applySimulationStateFields = (
  source: NonNullable<SidebarSyncMessage['simulation'] | SidebarSyncMessage['state']>,
  updates: DetachedStoreUpdates,
) => {
  if (typeof source.isSimulating === 'boolean') updates.isSimulating = source.isSimulating;
  if (typeof source.isPaused === 'boolean') updates.isPaused = source.isPaused;
  if (source.simulationSpeed === 1 || source.simulationSpeed === 5 || source.simulationSpeed === 10) {
    updates.simulationSpeed = source.simulationSpeed;
  }
  if (Array.isArray(source.activeSimulationEdges)) {
    updates.activeSimulationEdges = source.activeSimulationEdges;
  }
};

/** Resolves the target Internet node's simulation clock for detached profile windows. */
export const resolveProfileClock = (state: StoreState) => {
  const targetId =
    state.internetProfileTargetId ??
    state.nodes.find((node) => node.type === 'Internet')?.id;
  if (!targetId) return null;
  const target = state.nodes.find((node) => String(node.id) === String(targetId));
  const runtime = getNodeRuntime(String(targetId));
  const data = (target?.data ?? {}) as {
    currentHourIndex?: number;
    currentMinuteIndex?: number;
    currentTraffic?: number;
  };
  const currentHourIndex = runtime?.currentHourIndex ?? data.currentHourIndex;
  const currentMinuteIndex = runtime?.currentMinuteIndex ?? data.currentMinuteIndex;
  const currentTraffic = runtime?.currentTraffic ?? data.currentTraffic;
  return {
    nodeId: String(targetId),
    ...(currentHourIndex !== undefined ? { currentHourIndex } : {}),
    ...(currentMinuteIndex !== undefined ? { currentMinuteIndex } : {}),
    ...(currentTraffic !== undefined ? { currentTraffic } : {}),
  };
};

export type ProfileClock = NonNullable<ReturnType<typeof resolveProfileClock>>;

/** Mirrors the main window's profile clock into the detached window's lightweight store. */
const applyProfileClockSync = (
  clock: NonNullable<NonNullable<SidebarSyncMessage['simulation']>['clock']>,
) => {
  applyProfileClockWhenVisible(clock);
};

const CLOCK_BROADCAST_THROTTLE_MS = 50;

/** Creates a throttled publisher into the local lightweight profile clock store. */
export const createProfileClockPublisher = () => {
  let lastPublishAt = 0;
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingClock: ProfileClock | null = null;

  const flush = () => {
    pendingTimer = null;
    const nextClock = pendingClock;
    pendingClock = null;
    if (nextClock) {
      setProfileSimulationClock(nextClock);
      lastPublishAt = Date.now();
    }
  };

  return (clock: ProfileClock | null, immediate = false) => {
    if (!clock) return;
    pendingClock = clock;
    const elapsed = Date.now() - lastPublishAt;
    if (immediate || elapsed >= CLOCK_BROADCAST_THROTTLE_MS) {
      if (pendingTimer) clearTimeout(pendingTimer);
      flush();
      return;
    }
    if (pendingTimer) return;
    pendingTimer = setTimeout(flush, Math.max(0, CLOCK_BROADCAST_THROTTLE_MS - elapsed));
  };
};

/**
 * Creates a throttled broadcaster for detached Traffic Profile simulation state.
 * State/playback changes are sent immediately; clock/traffic updates are throttled.
 */
export const createSimulationStateBroadcaster = (
  channel: BroadcastChannel,
  getState: () => StoreState,
) => {
  let lastPostAt = 0;
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;

  const clearPending = () => {
    if (!pendingTimer) return;
    clearTimeout(pendingTimer);
    pendingTimer = null;
  };

  const post = (state: StoreState, clock: ReturnType<typeof resolveProfileClock>) => {
    clearPending();
    try {
      channel.postMessage({
        type: 'SIMULATION_STATE',
        simulation: {
          isSimulating: state.isSimulating,
          isPaused: state.isPaused,
          simulationSpeed: state.simulationSpeed,
          activeSimulationEdges: state.activeSimulationEdges,
          ...(clock ? { clock } : {}),
        },
      });
    } catch {
      // Channel may already be closed while a throttled update is flushing.
    }
    lastPostAt = Date.now();
  };

  const schedule = () => {
    if (pendingTimer) return;
    const elapsed = Date.now() - lastPostAt;
    const wait = Math.max(0, CLOCK_BROADCAST_THROTTLE_MS - elapsed);
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      const latest = getState();
      if (!latest.isInternetProfileModalDetached) return;
      post(latest, resolveProfileClock(latest));
    }, wait);
  };

  return (state: StoreState, clock: ReturnType<typeof resolveProfileClock>, immediate: boolean) => {
    if (!state.isInternetProfileModalDetached) return;
    const elapsed = Date.now() - lastPostAt;
    if (immediate || elapsed >= CLOCK_BROADCAST_THROTTLE_MS) {
      post(state, clock);
      return;
    }
    schedule();
  };
};

const applySimulationStateMessage = (msg: SidebarSyncMessage) => {
  if (!msg.simulation) return;
  const updates: DetachedStoreUpdates = {};
  applySimulationStateFields(msg.simulation, updates);
  if (Object.keys(updates).length > 0) useFlowStore.setState(updates);
  if (msg.simulation.clock) applyProfileClockSync(msg.simulation.clock);
};

const buildStateUpdate = (
  store: StoreState,
  state: NonNullable<SidebarSyncMessage['state']>,
): DetachedStoreUpdates => {
  const updates: DetachedStoreUpdates = {};
  if (state.colorMode && state.colorMode !== store.colorMode) updates.colorMode = state.colorMode;
  if (state.configuringNodeId !== undefined) updates.configuringNodeId = state.configuringNodeId;
  if (state.configuringEdgeId !== undefined) updates.configuringEdgeId = state.configuringEdgeId;
  if (state.internetProfileTargetId !== undefined) updates.internetProfileTargetId = state.internetProfileTargetId;
  if (state.isInternetProfileModalDetached !== undefined) {
    updates.isInternetProfileModalDetached = state.isInternetProfileModalDetached;
  }
  if (state.nodes !== undefined) updates.nodes = state.nodes;
  if (state.edges !== undefined) updates.edges = state.edges;
  if (state.savedResourceLimits !== undefined) updates.savedResourceLimits = state.savedResourceLimits;
  applySimulationStateFields(state, updates);
  return updates;
};

/** Applies STATE_UPDATE and SIMULATION_STATE messages in detached windows. */
export const handleDetachedMessage = (msg: SidebarSyncMessage, store: StoreState) => {
  if (msg.type === 'SIMULATION_STATE') {
    applySimulationStateMessage(msg);
    return;
  }
  if (msg.type !== 'STATE_UPDATE') return;
  const updates = buildStateUpdate(store, msg.state ?? {});
  if (Object.keys(updates).length > 0) {
    useFlowStore.setState(updates);
  }
};

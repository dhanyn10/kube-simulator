import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { pickSimulationSyncState } from './sidebarSimulationSync';

export type StoreState = ReturnType<typeof useFlowStore.getState>;
export type BackendGateway = ReturnType<typeof getBackendGateway>;

/**
 * Removes function-valued properties so nodes/edges can cross the BroadcastChannel.
 */
export const sanitizeForBroadcast = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(sanitizeForBroadcast);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [key, val] of Object.entries(value)) {
      if (typeof val !== 'function') {
        out[key] = sanitizeForBroadcast(val);
      }
    }
    return out;
  }
  return value;
};

export const sendStateToWindow = (channel: BroadcastChannel, store: StoreState) => {
  channel.postMessage({
    type: 'STATE_UPDATE',
    state: {
      colorMode: store.colorMode,
      configuringNodeId: store.configuringNodeId,
      configuringEdgeId: store.configuringEdgeId,
      internetProfileTargetId: store.internetProfileTargetId,
      isInternetProfileModalDetached: store.isInternetProfileModalDetached,
      nodes: sanitizeForBroadcast(store.nodes),
      edges: sanitizeForBroadcast(store.edges),
      ...pickSimulationSyncState(store),
      savedResourceLimits: sanitizeForBroadcast(store.savedResourceLimits),
    },
  });
};

/** Tracks the last broadcasted selecting state so we only broadcast real changes. */
export const createSettingsSyncSubscriber = (channel: BroadcastChannel, gw: BackendGateway) => {
  const prev = {
    configuringNodeId: useFlowStore.getState().configuringNodeId,
    configuringEdgeId: useFlowStore.getState().configuringEdgeId,
    internetProfileTargetId: useFlowStore.getState().internetProfileTargetId,
    isInternetProfileModalDetached: useFlowStore.getState().isInternetProfileModalDetached,
    isSimulating: useFlowStore.getState().isSimulating,
    isPaused: useFlowStore.getState().isPaused,
    simulationSpeed: useFlowStore.getState().simulationSpeed,
  };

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

    const trafficProfileChanged =
      state.internetProfileTargetId !== prev.internetProfileTargetId ||
      state.isInternetProfileModalDetached !== prev.isInternetProfileModalDetached;
    const simulationChanged =
      state.isSimulating !== prev.isSimulating ||
      state.isPaused !== prev.isPaused ||
      state.simulationSpeed !== prev.simulationSpeed;
    if (!trafficProfileChanged && !simulationChanged) return;
    const wasDetached = prev.isInternetProfileModalDetached;
    prev.internetProfileTargetId = state.internetProfileTargetId;
    prev.isInternetProfileModalDetached = state.isInternetProfileModalDetached;
    prev.isSimulating = state.isSimulating;
    prev.isPaused = state.isPaused;
    prev.simulationSpeed = state.simulationSpeed;
    if (state.isInternetProfileModalDetached || wasDetached) {
      sendStateToWindow(channel, state);
    }
  };
};

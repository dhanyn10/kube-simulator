import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { logger } from '@/features/logging/logger';
import { K8sResourceType } from '@/types';
import { applySimulationControl } from './sidebarSimulationSync';

export { handleDetachedMessage } from './sidebarSimulationSync';

export const SIDEBAR_CHANNEL_NAME = 'sidebar-sync-channel';

export interface SidebarSyncMessage {
  type:
    | 'ADD_NODE'
    | 'SYNC_STATE'
    | 'STATE_UPDATE'
    | 'ATTACH_SIDEBAR'
    | 'DETACH_SIDEBAR'
    | 'UPDATE_NODE_DATA'
    | 'SELECT_NODE'
    | 'ATTACH_INTERNET_PROFILE_MODAL'
    | 'CLOSE_INTERNET_PROFILE_MODAL'
    | 'TRAFFIC_PROFILE_DETACHED_CLOSED'
    | 'CLOSE_TRAFFIC_PROFILE_WINDOW'
    | 'SIMULATION_CONTROL'
    | 'SIMULATION_STATE'
    | 'MODAL_REQUEST';
  side?: 'left' | 'right';
  nodeType?: K8sResourceType;
  nodeId?: string;
  modalId?: string;
  action?: 'start' | 'pause' | 'resume' | 'stop' | 'speed';
  speed?: number;
  simulation?: {
    isSimulating?: boolean;
    isPaused?: boolean;
    simulationSpeed?: number;
  };
  data?: any;
  state?: {
    colorMode?: 'dark' | 'light';
    configuringNodeId?: string | null;
    configuringEdgeId?: string | null;
    internetProfileTargetId?: string | null;
    isInternetProfileModalDetached?: boolean;
    nodes?: any[];
    edges?: any[];
    isSimulating?: boolean;
    isPaused?: boolean;
    simulationSpeed?: number;
    savedResourceLimits?: any[];
  };
}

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
      isSimulating: store.isSimulating,
      isPaused: store.isPaused,
      simulationSpeed: store.simulationSpeed,
      savedResourceLimits: sanitizeForBroadcast(store.savedResourceLimits),
    },
  });
};

/** Narrows an untrusted value to a supported sidebar side. */
export const isSidebarSide = (value: unknown): value is 'left' | 'right' =>
  value === 'left' || value === 'right';

export const attachSidebarToMainWindow = (side: 'left' | 'right', store: StoreState, gw: BackendGateway) => {
  if (side === 'left') {
    store.setSidebarDetached(false);
    store.setSidebarVisible(true);
  } else {
    store.setRightSidebarDetached(false);
    store.setRightSidebarVisible(true);
  }
  void gw.closeSidebarWindow(side).catch((err) => {
    logger.warn('[sidebarSync] Failed to close sidebar window:', err);
  });
};

// Tracks closes requested by this window (attach/close/unload) so the
// resulting backend `traffic-profile-detached-closed` event does not reset
// state that was just set intentionally (e.g. attach back to the modal).
let pendingProgrammaticTrafficProfileCloses = 0;

export const consumeProgrammaticTrafficProfileClose = (): boolean => {
  if (pendingProgrammaticTrafficProfileCloses <= 0) return false;
  pendingProgrammaticTrafficProfileCloses -= 1;
  return true;
};

const releaseProgrammaticTrafficProfileClose = () => {
  if (pendingProgrammaticTrafficProfileCloses > 0) {
    pendingProgrammaticTrafficProfileCloses -= 1;
  }
};

export const closeTrafficProfileWindowProgrammatically = (gw: BackendGateway): Promise<boolean> => {
  pendingProgrammaticTrafficProfileCloses += 1;
  return Promise.resolve(gw.closeTrafficProfileWindow())
    .then((closed) => {
      if (!closed) releaseProgrammaticTrafficProfileClose();
      return closed;
    })
    .catch((error) => {
      releaseProgrammaticTrafficProfileClose();
      throw error;
    });
};

export const attachInternetProfileModalToMainWindow = (store: StoreState, gw: BackendGateway) => {
  store.setInternetProfileModalDetached(false);
  if (store.internetProfileTargetId) {
    store.setInternetProfileModalOpen(true);
  }
  void closeTrafficProfileWindowProgrammatically(gw).catch((err) => {
    logger.warn('[sidebarSync] Failed to close Traffic Profile window after attach:', err);
  });
};

export const closeInternetProfileModal = (store: StoreState, gw: BackendGateway) => {
  store.setInternetProfileModalDetached(false);
  store.setInternetProfileModalOpen(false);
  store.setInternetProfileTargetId(null);
  void closeTrafficProfileWindowProgrammatically(gw).catch((err) => {
    logger.warn('[sidebarSync] Failed to close Traffic Profile window:', err);
  });
};

export const resetInternetProfileModalAfterDetachedClose = (store: StoreState) => {
  store.setInternetProfileModalDetached(false);
  store.setInternetProfileModalOpen(false);
  store.setInternetProfileTargetId(null);
};

/** Returns true when running inside the detached right sidebar window. */
export const isDetachedRightWindow = (): boolean => {
  const searchParams = new URLSearchParams(globalThis.location?.search || '');
  return searchParams.get('mode') === 'sidebar-right';
};

export const openModalRequest = (
  modalId: string,
  nodeId: string | null = null,
  gw?: BackendGateway,
) => {
  const store = useFlowStore.getState();
  if (modalId === 'INTERNET_PROFILE_MODAL') {
    if (nodeId) store.setInternetProfileTargetId(nodeId);
    store.setInternetProfileModalOpen(true);
    if (!gw) {
      store.setInternetProfileModalDetached(false);
      return;
    }
    store.setInternetProfileModalDetached(true);
    const restoreAttached = () => {
      useFlowStore.getState().setInternetProfileModalDetached(false);
    };
    void gw.openTrafficProfileWindow().then((opened) => {
      if (!opened) restoreAttached();
    }).catch(restoreAttached);
  } else if (modalId === 'KUBE_IAM') {
    store.setKubeIamModalOpen(true);
  } else if (modalId === 'WORKER_BUDGET') {
    store.setWorkerBudgetModalOpen(true);
  } else if (modalId === 'CONFIG_MAP_LIST') {
    store.setConfigMapModalTargetNode({ id: 'cluster-storage', label: 'Cluster ConfigMaps', initialViewMode: 'list' });
  } else if (modalId === 'SECRET_LIST') {
    store.setSecretModalTargetNode({ id: 'cluster-storage', label: 'Cluster Secrets', initialViewMode: 'list' });
  } else if (modalId === 'HPA_LIST') {
    store.setHpaModalTargetNode({ id: 'cluster-scaling', label: 'Cluster HPAs', initialViewMode: 'list' });
  } else if (modalId === 'VPA_LIST') {
    store.setVpaModalTargetNode({ id: 'cluster-scaling', label: 'Cluster VPAs', initialViewMode: 'list' });
  } else if (modalId === 'RESOURCE_LIMIT_LIST') {
    store.setResourceLimitModalTargetNode({ id: 'cluster-scaling', label: 'Cluster Resource Limits', initialViewMode: 'list' });
  }
};

export const handleMainWindowMessage = (
  msg: SidebarSyncMessage,
  channel: BroadcastChannel,
  store: StoreState,
  gw: BackendGateway,
) => {
  if (msg.type === 'SYNC_STATE') {
    sendStateToWindow(channel, store);
  } else if (msg.type === 'ADD_NODE' && msg.nodeType) {
    store.addNode(msg.nodeType);
  } else if (msg.type === 'UPDATE_NODE_DATA' && msg.nodeId && msg.data) {
    store.updateNodeData(msg.nodeId, msg.data);
  } else if (msg.type === 'SIMULATION_CONTROL') {
    applySimulationControl(store, msg.action, msg.speed);
  } else if (msg.type === 'ATTACH_SIDEBAR' && isSidebarSide(msg.side)) {
    attachSidebarToMainWindow(msg.side, store, gw);
  } else if (msg.type === 'ATTACH_INTERNET_PROFILE_MODAL') {
    attachInternetProfileModalToMainWindow(store, gw);
  } else if (msg.type === 'CLOSE_INTERNET_PROFILE_MODAL') {
    closeInternetProfileModal(store, gw);
  } else if (msg.type === 'TRAFFIC_PROFILE_DETACHED_CLOSED') {
    resetInternetProfileModalAfterDetachedClose(store);
  } else if (msg.type === 'MODAL_REQUEST' && msg.modalId) {
    openModalRequest(msg.modalId, msg.nodeId ?? null, gw);
  }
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

    const simulationChanged =
      state.isSimulating !== prev.isSimulating ||
      state.isPaused !== prev.isPaused ||
      state.simulationSpeed !== prev.simulationSpeed;
    if (simulationChanged) {
      prev.isSimulating = state.isSimulating;
      prev.isPaused = state.isPaused;
      prev.simulationSpeed = state.simulationSpeed;
      if (state.isInternetProfileModalDetached) {
        channel.postMessage({
          type: 'SIMULATION_STATE',
          simulation: {
            isSimulating: state.isSimulating,
            isPaused: state.isPaused,
            simulationSpeed: state.simulationSpeed,
          },
        });
      }
    }

    const trafficProfileChanged =
      state.internetProfileTargetId !== prev.internetProfileTargetId ||
      state.isInternetProfileModalDetached !== prev.isInternetProfileModalDetached;
    if (!trafficProfileChanged) return;
    const wasDetached = prev.isInternetProfileModalDetached;
    prev.internetProfileTargetId = state.internetProfileTargetId;
    prev.isInternetProfileModalDetached = state.isInternetProfileModalDetached;
    if (state.isInternetProfileModalDetached || wasDetached) {
      sendStateToWindow(channel, state);
    }
  };
};

/** Applies a selecting change reported by the main window to the detached window's store. */
export const applyDetachedSettings = (nodeId: string | null, edgeId: string | null) => {
  useFlowStore.setState({ configuringNodeId: nodeId, configuringEdgeId: edgeId });
};

import type { useFlowStore } from '@/store';
import type { getBackendGateway } from '@/gateway';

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
      activeSimulationEdges: sanitizeForBroadcast(store.activeSimulationEdges),
      savedResourceLimits: sanitizeForBroadcast(store.savedResourceLimits),
    },
  });
};

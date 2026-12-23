import { useFlowStore } from '@/store';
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

export const applySimulationStateFields = (
  source: SidebarSyncMessage['simulation'] | SidebarSyncMessage['state'],
  updates: DetachedStoreUpdates,
) => {
  if (!source) return;
  if (typeof source.isSimulating === 'boolean') updates.isSimulating = source.isSimulating;
  if (typeof source.isPaused === 'boolean') updates.isPaused = source.isPaused;
  if (source.simulationSpeed === 1 || source.simulationSpeed === 5 || source.simulationSpeed === 10) {
    updates.simulationSpeed = source.simulationSpeed;
  }
};

/** Resolves the target Internet node's simulation clock for detached profile windows. */
export const resolveProfileClock = (state: StoreState) => {
  const targetId =
    state.internetProfileTargetId ??
    state.nodes.find((node) => node.type === 'Internet')?.id;
  if (!targetId) return null;
  const target = state.nodes.find((node) => String(node.id) === String(targetId));
  return {
    nodeId: String(targetId),
    currentHourIndex: target?.data?.currentHourIndex,
    currentMinuteIndex: target?.data?.currentMinuteIndex,
  };
};

export const applyProfileClockSync = (
  clock: NonNullable<NonNullable<SidebarSyncMessage['simulation']>['clock']>,
) => {
  const nodes = useFlowStore.getState().nodes;
  const index = nodes.findIndex((node) => String(node.id) === clock.nodeId);
  if (index === -1) return;
  const node = nodes[index];
  const data = node.data ?? {};
  if (
    data.currentHourIndex === clock.currentHourIndex &&
    data.currentMinuteIndex === clock.currentMinuteIndex
  ) {
    return;
  }
  const nextNodes = [...nodes];
  nextNodes[index] = {
    ...node,
    data: {
      ...data,
      currentHourIndex: clock.currentHourIndex,
      currentMinuteIndex: clock.currentMinuteIndex,
    },
  };
  useFlowStore.setState({ nodes: nextNodes });
};

/** Applies STATE_UPDATE and SIMULATION_STATE messages in detached windows. */
export const handleDetachedMessage = (msg: SidebarSyncMessage, store: StoreState) => {
  if (msg.type === 'SIMULATION_STATE') {
    const updates: DetachedStoreUpdates = {};
    applySimulationStateFields(msg.simulation, updates);
    if (Object.keys(updates).length > 0) useFlowStore.setState(updates);
    if (msg.simulation?.clock) applyProfileClockSync(msg.simulation.clock);
    return;
  }
  if (msg.type !== 'STATE_UPDATE') return;
  const state = msg.state ?? {};
  const {
    colorMode,
    configuringNodeId,
    configuringEdgeId,
    internetProfileTargetId,
    isInternetProfileModalDetached,
    nodes,
    edges,
  } = state;
  const updates: DetachedStoreUpdates = {};
  if (colorMode && colorMode !== store.colorMode) updates.colorMode = colorMode;
  if (configuringNodeId !== undefined) updates.configuringNodeId = configuringNodeId;
  if (configuringEdgeId !== undefined) updates.configuringEdgeId = configuringEdgeId;
  if (internetProfileTargetId !== undefined) updates.internetProfileTargetId = internetProfileTargetId;
  if (isInternetProfileModalDetached !== undefined) {
    updates.isInternetProfileModalDetached = isInternetProfileModalDetached;
  }
  if (nodes !== undefined) updates.nodes = nodes;
  if (edges !== undefined) updates.edges = edges;
  if (state.savedResourceLimits !== undefined) updates.savedResourceLimits = state.savedResourceLimits;
  applySimulationStateFields(state, updates);
  if (Object.keys(updates).length > 0) {
    useFlowStore.setState(updates);
  }
};

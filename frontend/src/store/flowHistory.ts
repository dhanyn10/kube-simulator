import { logger } from '@/features/logging/logger';
import { getBackendGateway } from '@/gateway';
import { flowStore } from './flowStore';
import { scheduleAutosave } from './flowAutosave';

let isApplyingHistory = false;

// Initial capture (base state)
setTimeout(() => {
  const state = flowStore.getState();
  const snapshot = JSON.stringify({
    nodes: state.nodes,
    edges: state.edges,
    actionName: 'Initial State',
    timestamp: Date.now()
  });
  const initGw = getBackendGateway();
  void initGw.pushHistory(snapshot).then(() => {
    logger.info('[History] Initial state recorded to Go database');
  }).catch(() => {});
}, 500);

flowStore.subscribe((state, prevState) => {
  if (isApplyingHistory) return;

  // Only record if lastActionId changed
  if (state.lastActionId !== prevState.lastActionId) {
    const snapshot = JSON.stringify({
      nodes: state.nodes,
      edges: state.edges,
      actionName: state.lastActionName,
      timestamp: Date.now()
    });

    logger.info(`[History] Recording event: ${state.lastActionName} (${state.lastActionId})`);
    
    // Push to Go Backend "Database"
    const subGw = getBackendGateway();
    void Promise.resolve(subGw.pushHistory(snapshot))
      .then(() => {
        void state.fetchHistoryLogs?.();
      })
      .catch(() => {});

    // Schedule debounced autosave on state changes
    scheduleAutosave(state);
  }
});

/**
 * Applies a history state JSON snapshot to the store.
 * On parse failure, logs the error and re-enables applying history.
 *
 * @param json - Serialized history snapshot string (nodes, edges, actionName).
 */
export const applyHistoryState = (json: string) => {
  if (!json) return;
  try {
    const data = JSON.parse(json);
    isApplyingHistory = true;
    flowStore.setState({
      nodes: data.nodes,
      edges: data.edges,
      lastActionId: `history-apply-${Date.now()}`,
      lastActionName: `Applied: ${data.actionName}`
    });
    isApplyingHistory = false;
    void flowStore.getState().fetchHistoryLogs();
    logger.info(`[History] Applied state from log: ${data.actionName}`);
  } catch (error) {
    logger.error('[History] Failed to apply state:', error);
    isApplyingHistory = false;
  }
};

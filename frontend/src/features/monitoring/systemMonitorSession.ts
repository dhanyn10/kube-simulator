import { getBackendGateway } from '@/gateway';
import { useFlowStore } from '@/store';
import {
  discardSimulationMetricSession,
  suppressPersistedMetricHistory,
} from '@/features/simulation/metricHistoryRecorder';

const ignoreRejection = (action: () => Promise<unknown>): void => {
  try {
    void Promise.resolve(action()).catch(() => {});
  } catch {
    // Gateway unavailable (e.g. detached popup without Wails runtime)
  }
};

/**
 * Clears ephemeral System Monitor data for the monitoring session that just
 * closed: drops in-memory metrics and buffered recorder points, clears the
 * backend cached snapshot, deletes persisted metric history, and suppresses
 * saved-history fallback until a new simulation run captures metrics.
 */
export const resetSystemMonitorSession = (): void => {
  discardSimulationMetricSession();
  suppressPersistedMetricHistory();
  useFlowStore.setState({ simulationMetrics: {} });
  const gateway = getBackendGateway();
  ignoreRejection(() => gateway.broadcastSimulationSnapshot('{}'));
  ignoreRejection(() => gateway.clearSimulationMetricHistory());
};

/**
 * Updates the inline monitoring visibility. Closing the panel resets the
 * monitoring session; opening it (including after a detach) leaves data intact.
 */
export const setMonitoringOpenWithReset = (open: boolean): void => {
  if (!open) {
    resetSystemMonitorSession();
  }
  useFlowStore.getState().setMonitoringOpen(open);
};

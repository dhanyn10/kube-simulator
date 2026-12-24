import { useCallback, useEffect, useRef, useState } from 'react';
import { getBackendGateway } from '@/gateway';
import {
  parsePersistedHistoryResult,
  type PersistedMetricHistory,
} from './persistedHistoryHelpers';
import { isPersistedMetricHistorySuppressed } from '@/features/simulation/metricHistoryRecorder';

export const PERSISTED_HISTORY_PAGE_LIMIT = 4000;

const queryHistory = async (payload: Record<string, unknown>): Promise<PersistedMetricHistory | null> => {
  try {
    const response = await getBackendGateway().querySimulationMetricHistory(JSON.stringify(payload));
    return parsePersistedHistoryResult(response);
  } catch {
    return null;
  }
};

const loadLatestHistory = async (): Promise<PersistedMetricHistory | null> => {
  const first = await queryHistory({ latest: true, limit: PERSISTED_HISTORY_PAGE_LIMIT });
  if (!first || !first.hasMore || first.total <= PERSISTED_HISTORY_PAGE_LIMIT) {
    return first;
  }
  const offset = Math.max(0, first.total - PERSISTED_HISTORY_PAGE_LIMIT);
  const tail = await queryHistory({
    runId: first.runId,
    limit: PERSISTED_HISTORY_PAGE_LIMIT,
    offset,
  });
  return tail ?? first;
};

/**
 * Loads the newest persisted metric run (tail window when the run is large)
 * so the detached System Monitor can show saved charts after a restart or idle open.
 */
export const usePersistedMetricHistory = () => {
  const [savedHistory, setSavedHistory] = useState<PersistedMetricHistory | null>(null);
  const [isSavedHistoryLoading, setIsSavedHistoryLoading] = useState(false);
  const requestIdRef = useRef(0);

  const reloadSavedHistory = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setIsSavedHistoryLoading(true);
    const result = await loadLatestHistory();
    if (requestIdRef.current !== requestId) return;
    setSavedHistory(result);
    setIsSavedHistoryLoading(false);
  }, []);

  useEffect(() => {
    if (isPersistedMetricHistorySuppressed()) {
      requestIdRef.current += 1;
      setSavedHistory(null);
      setIsSavedHistoryLoading(false);
      return;
    }
    void reloadSavedHistory();
    return () => {
      requestIdRef.current += 1;
    };
  }, [reloadSavedHistory]);

  return { savedHistory, isSavedHistoryLoading, reloadSavedHistory };
};

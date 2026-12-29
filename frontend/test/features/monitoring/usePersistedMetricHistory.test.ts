import { describe, expect, it, vi, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { getBackendGateway } from '@/gateway';
import {
  PERSISTED_HISTORY_PAGE_LIMIT,
  usePersistedMetricHistory,
} from '@/features/monitoring/usePersistedMetricHistory';
import {
  beginSimulationMetricRun,
  resetMetricHistoryRecorder,
  suppressPersistedMetricHistory,
} from '@/features/simulation/metricHistoryRecorder';

const makeResponse = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  runId: 'run-saved',
  mode: 'raw',
  total: 1,
  hasMore: false,
  points: [
    {
      workloadId: 'dep-1',
      tickIndex: 1,
      minuteIndex: 1,
      timestamp: 100,
      cpuPercent: 20,
      memoryPercent: 30,
      cpuValue: 200,
      memoryValue: 300,
      replicas: 2,
    },
  ],
  ...overrides,
});

describe('usePersistedMetricHistory', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetMetricHistoryRecorder();
  });

  it('loads the latest saved run and exposes chart-ready groups', async () => {
    const gw = getBackendGateway();
    const querySpy = vi
      .spyOn(gw, 'querySimulationMetricHistory')
      .mockResolvedValue(makeResponse());

    const { result } = renderHook(() => usePersistedMetricHistory());
    await waitFor(() => expect(result.current.isSavedHistoryLoading).toBe(false));

    expect(querySpy).toHaveBeenCalledWith(
      JSON.stringify({ latest: true, limit: PERSISTED_HISTORY_PAGE_LIMIT })
    );
    expect(result.current.savedHistory?.runId).toBe('run-saved');
    expect(result.current.savedHistory?.metrics['dep-1']).toHaveLength(1);
    expect(result.current.savedHistory?.deployments[0]).toMatchObject({
      id: 'dep-1',
      label: 'dep-1',
      replicas: 2,
    });
  });

  it('fetches the tail window when the persisted run exceeds the page limit', async () => {
    const gw = getBackendGateway();
    const total = PERSISTED_HISTORY_PAGE_LIMIT + 1500;
    const querySpy = vi
      .spyOn(gw, 'querySimulationMetricHistory')
      .mockResolvedValueOnce(makeResponse({
        runId: 'run-big',
        total,
        hasMore: true,
        points: [{ workloadId: 'dep-old', tickIndex: 1, cpuPercent: 5 }],
      }))
      .mockResolvedValueOnce(makeResponse({
        runId: 'run-big',
        total,
        hasMore: true,
        points: [{ workloadId: 'dep-new', tickIndex: 99, cpuPercent: 80 }],
      }));

    const { result } = renderHook(() => usePersistedMetricHistory());
    await waitFor(() => expect(result.current.savedHistory?.runId).toBe('run-big'));

    expect(querySpy).toHaveBeenCalledTimes(2);
    expect(JSON.parse(querySpy.mock.calls[1][0] as string)).toEqual({
      runId: 'run-big',
      limit: PERSISTED_HISTORY_PAGE_LIMIT,
      offset: total - PERSISTED_HISTORY_PAGE_LIMIT,
    });
    expect(result.current.savedHistory?.metrics['dep-new']).toHaveLength(1);
    expect(result.current.savedHistory?.metrics['dep-old']).toBeUndefined();
  });

  it('falls back to the first page when the tail request returns invalid data', async () => {
    const gw = getBackendGateway();
    const total = PERSISTED_HISTORY_PAGE_LIMIT + 100;
    const querySpy = vi
      .spyOn(gw, 'querySimulationMetricHistory')
      .mockResolvedValueOnce(makeResponse({
        runId: 'run-big',
        total,
        hasMore: true,
      }))
      .mockResolvedValueOnce('{"error":"invalid metric history query"}');

    const { result } = renderHook(() => usePersistedMetricHistory());
    await waitFor(() => expect(result.current.isSavedHistoryLoading).toBe(false));

    expect(querySpy).toHaveBeenCalledTimes(2);
    expect(result.current.savedHistory?.runId).toBe('run-big');
  });

  it('clears saved history when the backend returns invalid data and supports reload', async () => {
    const gw = getBackendGateway();
    const querySpy = vi
      .spyOn(gw, 'querySimulationMetricHistory')
      .mockResolvedValueOnce('{"error":"invalid metric history query"}')
      .mockResolvedValueOnce(makeResponse());

    const { result } = renderHook(() => usePersistedMetricHistory());
    await waitFor(() => expect(result.current.isSavedHistoryLoading).toBe(false));
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(result.current.savedHistory).toBeNull();

    await act(async () => {
      await result.current.reloadSavedHistory();
    });
    expect(querySpy).toHaveBeenCalledTimes(2);
    expect(result.current.savedHistory?.runId).toBe('run-saved');
  });

  it('returns null history when the gateway rejects', async () => {
    const gw = getBackendGateway();
    vi.spyOn(gw, 'querySimulationMetricHistory').mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => usePersistedMetricHistory());
    await waitFor(() => expect(result.current.isSavedHistoryLoading).toBe(false));
    expect(result.current.savedHistory).toBeNull();
  });

  it('skips loading saved history while the session is suppressed after close', () => {
    const gw = getBackendGateway();
    const querySpy = vi
      .spyOn(gw, 'querySimulationMetricHistory')
      .mockResolvedValue(makeResponse());
    suppressPersistedMetricHistory();

    const { result } = renderHook(() => usePersistedMetricHistory());

    expect(querySpy).not.toHaveBeenCalled();
    expect(result.current.savedHistory).toBeNull();
    expect(result.current.isSavedHistoryLoading).toBe(false);
  });

  it('loads saved history from gateway after a new run begins (dashboard reopen)', async () => {
    const gw = getBackendGateway();
    const querySpy = vi
      .spyOn(gw, 'querySimulationMetricHistory')
      .mockResolvedValue(makeResponse());
    suppressPersistedMetricHistory();
    beginSimulationMetricRun();

    const { result } = renderHook(() => usePersistedMetricHistory());
    await waitFor(() => expect(result.current.savedHistory?.runId).toBe('run-saved'));

    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(result.current.savedHistory?.runId).toBe('run-saved');
  });
});

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';
import { useFlowStore } from '@/store';
import { resetSystemMonitorSession } from '@/features/monitoring/systemMonitorSession';
import {
  captureMetricHistory,
  getCurrentMetricRunId,
  isPersistedMetricHistorySuppressed,
  resetMetricHistoryRecorder,
} from '@/features/simulation/metricHistoryRecorder';

describe('resetSystemMonitorSession', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    vi.useFakeTimers();
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    resetMetricHistoryRecorder();
  });

  afterEach(() => {
    resetMetricHistoryRecorder();
    resetBackendGateway();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clears store metrics, backend snapshot, persisted history and recorder state', async () => {
    await gateway.recordSimulationMetricBatch(JSON.stringify({
      runId: 'run-old',
      points: [{ workloadId: 'dep-1', tickIndex: 1, cpuPercent: 50 }],
    }));
    await gateway.flushSimulationMetricHistory();
    useFlowStore.setState({
      simulationMetrics: {
        'dep-1': [{ cpuPercent: 50, memoryPercent: 40, cpuValue: 1, memoryValue: 2 }],
      },
    });
    captureMetricHistory({
      'dep-1': [{
        cpuPercent: 60,
        memoryPercent: 40,
        cpuValue: 1,
        memoryValue: 2,
        cpuLimit: 1000,
        memoryLimit: 1000,
        isThrottled: false,
        isOOM: false,
        tickIndex: 2,
        minuteIndex: 1,
      }],
    });
    const runBefore = getCurrentMetricRunId();
    const snapshotSpy = vi.spyOn(gateway, 'broadcastSimulationSnapshot');
    const clearSpy = vi.spyOn(gateway, 'clearSimulationMetricHistory');

    resetSystemMonitorSession();

    expect(useFlowStore.getState().simulationMetrics).toEqual({});
    expect(snapshotSpy).toHaveBeenCalledWith('{}');
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(isPersistedMetricHistorySuppressed()).toBe(true);
    expect(getCurrentMetricRunId()).not.toBe(runBefore);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await gateway.getSimulationMetricHistory('run-old')).toBe('[]');
  });

  it('drops buffered points without persisting them', async () => {
    const recordSpy = vi.spyOn(gateway, 'recordSimulationMetricBatch');
    captureMetricHistory({
      'dep-1': [{
        cpuPercent: 60,
        memoryPercent: 40,
        cpuValue: 1,
        memoryValue: 2,
        cpuLimit: 1000,
        memoryLimit: 1000,
        isThrottled: false,
        isOOM: false,
        tickIndex: 2,
        minuteIndex: 1,
      }],
    });

    resetSystemMonitorSession();
    await vi.advanceTimersByTimeAsync(2000);

    expect(recordSpy).not.toHaveBeenCalled();
  });
});

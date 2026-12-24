import { describe, expect, it, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { getBackendGateway } from '@/gateway';
import { useSystemMonitorDashboard } from '@/features/monitoring/useSystemMonitorDashboard';

describe('useSystemMonitorDashboard saved history fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hydrates metrics and deployments from the latest persisted run when no live data exists', async () => {
    vi.spyOn(getBackendGateway(), 'querySimulationMetricHistory').mockResolvedValue(JSON.stringify({
      runId: 'run-saved',
      mode: 'raw',
      total: 2,
      hasMore: false,
      points: [
        {
          workloadId: 'dep-saved',
          tickIndex: 10,
          minuteIndex: 65,
          timestamp: 1000,
          cpuPercent: 40,
          memoryPercent: 50,
          cpuValue: 400,
          memoryValue: 500,
          cpuLimit: 1000,
          memoryLimit: 1000,
          trafficRpm: 120,
          latencyMs: 15,
          replicas: 2,
          isThrottled: false,
          isOOM: false,
        },
        {
          workloadId: 'dep-saved',
          tickIndex: 11,
          minuteIndex: 66,
          timestamp: 2000,
          cpuPercent: 60,
          memoryPercent: 55,
          cpuValue: 600,
          memoryValue: 550,
          cpuLimit: 1000,
          memoryLimit: 1000,
          trafficRpm: 150,
          latencyMs: 18,
          replicas: 2,
          isThrottled: false,
          isOOM: false,
        },
      ],
    }));

    const { result } = renderHook(() => useSystemMonitorDashboard());
    await waitFor(() => expect(result.current.isUsingSavedHistory).toBe(true));

    expect(result.current.savedHistoryRunId).toBe('run-saved');
    expect(result.current.savedHistoryPointCount).toBe(2);
    expect(result.current.metrics['dep-saved']).toHaveLength(2);
    expect(result.current.deployments).toEqual([
      { id: 'dep-saved', label: 'dep-saved', replicas: 2, readyReplicas: 2 },
    ]);
    expect(result.current.simulatedTime).toBe('01:06');
    expect(result.current.clusterTotals.cpuPercent).toBe(60);
  });
});

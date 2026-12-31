import { describe, expect, it } from 'vitest';
import { parsePersistedHistoryResult } from '@/features/monitoring/persistedHistoryHelpers';

describe('parsePersistedHistoryResult', () => {
  it('groups points by workload, sorts them, and synthesizes deployments', () => {
    const json = JSON.stringify({
      runId: 'run-saved',
      total: 3,
      hasMore: false,
      points: [
        { workloadId: 'dep-b', tickIndex: 2, timestamp: 200, minuteIndex: 2, replicas: 3, cpuPercent: 55 },
        { workloadId: 'dep-a', tickIndex: 2, timestamp: 220, minuteIndex: 2, replicas: 1, cpuPercent: 25 },
        { workloadId: 'dep-a', tickIndex: 1, timestamp: 120, minuteIndex: 1, replicas: 2, cpuPercent: 15 },
      ],
    });

    const parsed = parsePersistedHistoryResult(json);
    expect(parsed).not.toBeNull();
    expect(parsed?.runId).toBe('run-saved');
    expect(parsed?.pointCount).toBe(3);
    expect(parsed?.total).toBe(3);
    expect(parsed?.hasMore).toBe(false);
    expect(Object.keys(parsed?.metrics ?? {})).toEqual(['dep-a', 'dep-b']);
    expect(parsed?.metrics['dep-a'].map((point) => point.tickIndex)).toEqual([1, 2]);
    expect(parsed?.metrics['dep-a'][1]).toMatchObject({
      cpuPercent: 25,
      memoryPercent: 0,
      minuteIndex: 2,
      tickIndex: 2,
      replicas: 1,
      isThrottled: false,
      isOOM: false,
    });
    expect(parsed?.deployments).toEqual([
      { id: 'dep-a', label: 'dep-a', replicas: 1, readyReplicas: 1 },
      { id: 'dep-b', label: 'dep-b', replicas: 3, readyReplicas: 3 },
    ]);
  });

  it('marks truncated responses as having more and falls back to point count', () => {
    const parsed = parsePersistedHistoryResult(JSON.stringify({
      runId: 'run-tail',
      hasMore: true,
      points: [
        { workloadId: 'dep-1', tickIndex: 5, cpuPercent: 70, replicas: 4 },
      ],
    }));
    expect(parsed?.total).toBe(1);
    expect(parsed?.hasMore).toBe(true);
    expect(parsed?.deployments[0]).toMatchObject({ replicas: 4, readyReplicas: 4 });
  });

  it('returns null for malformed, error, empty, or point-less responses', () => {
    expect(parsePersistedHistoryResult('not-json')).toBeNull();
    expect(parsePersistedHistoryResult('null')).toBeNull();
    expect(parsePersistedHistoryResult('{"error":"bad query"}')).toBeNull();
    expect(parsePersistedHistoryResult('{"runId":"","points":[]}')).toBeNull();
    expect(parsePersistedHistoryResult('{"runId":"run-1","points":[]}')).toBeNull();
    expect(parsePersistedHistoryResult('{"runId":"run-1","points":[{"tickIndex":1}]}')).toBeNull();
  });

  it('orders same-tick points by timestamp', () => {
    const parsed = parsePersistedHistoryResult(JSON.stringify({
      runId: 'run-tie',
      points: [
        { workloadId: 'dep-1', tickIndex: 4, timestamp: 300, replicas: 1 },
        { workloadId: 'dep-1', tickIndex: 4, timestamp: 100, replicas: 2 },
      ],
    }));

    expect(parsed?.metrics['dep-1'].map((point) => point.timestamp)).toEqual([100, 300]);
  });
});

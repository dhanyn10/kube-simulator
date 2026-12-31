import { describe, it, expect } from 'vitest';
import { queryMockMetricHistory } from '@/gateway/mockMetricHistoryQuery';

describe('queryMockMetricHistory edge ordering and empty buckets', () => {
  const state = {
    metricHistory: [
      { runId: 'run-1', workloadId: 'dep-b', tickIndex: 2, timestamp: 100 },
      { runId: 'run-1', workloadId: 'dep-a', tickIndex: 2, timestamp: 100 },
      { runId: 'run-1', workloadId: 'dep-c', tickIndex: 1, timestamp: 100 },
    ],
  };

  it('sorts raw points by timestamp, tick, then workload id', () => {
    const result = JSON.parse(
      queryMockMetricHistory(state, JSON.stringify({ runId: 'run-1' }))
    );

    expect(result.mode).toBe('raw');
    expect(result.points.map((point: any) => point.workloadId)).toEqual([
      'dep-c',
      'dep-a',
      'dep-b',
    ]);
  });

  it('returns an aggregated empty result when no run id is provided', () => {
    const result = JSON.parse(
      queryMockMetricHistory(state, JSON.stringify({ bucketSize: 5 }))
    );

    expect(result.mode).toBe('aggregated');
    expect(result.buckets).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.hasMore).toBe(false);
  });
});

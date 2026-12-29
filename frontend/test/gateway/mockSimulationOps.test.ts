import { describe, it, expect } from 'vitest';
import { createMockSimulationState, mockSimulationOps } from '@/gateway/mockSimulationOps';

describe('mockSimulationOps recordSimulationMetricBatch edge branches', () => {
  it('rejects batches whose runId is not a string', async () => {
    const state = createMockSimulationState();

    await expect(
      mockSimulationOps.recordSimulationMetricBatch(
        state,
        JSON.stringify({ runId: 123, points: [] })
      )
    ).resolves.toBe(false);
    expect(state.metricHistory).toEqual([]);
  });

  it('uses empty fallbacks when keying existing history entries without workload metadata', async () => {
    const state = createMockSimulationState();
    state.metricHistory = [{ runId: 'run-1' }];

    await expect(
      mockSimulationOps.recordSimulationMetricBatch(
        state,
        JSON.stringify({
          runId: 'run-1',
          points: [{ workloadId: 'dep-1', tickIndex: 0, cpuPercent: 10 }],
        })
      )
    ).resolves.toBe(true);

    expect(state.metricHistory).toEqual([
      { runId: 'run-1' },
      { runId: 'run-1', workloadId: 'dep-1', tickIndex: 0, cpuPercent: 10 },
    ]);
  });

  it('skips null, non-string workload, and invalid tick points', async () => {
    const state = createMockSimulationState();

    await expect(
      mockSimulationOps.recordSimulationMetricBatch(
        state,
        JSON.stringify({
          runId: 'run-1',
          points: [
            null,
            { workloadId: 123, tickIndex: 1 },
            { workloadId: 'dep-1', tickIndex: -1 },
            { workloadId: 'dep-1' },
            { workloadId: 'dep-1', tickIndex: 2, cpuPercent: 20 },
          ],
        })
      )
    ).resolves.toBe(true);

    expect(state.metricHistory).toEqual([
      { runId: 'run-1', workloadId: 'dep-1', tickIndex: 2, cpuPercent: 20 },
    ]);
  });
});

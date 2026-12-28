import { describe, it, expect } from 'vitest';
import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary } from '@/features/monitoring/types';
import { buildIncrementalChartData } from '@/features/monitoring/incrementalChartOutput';
import {
  addBucketValue,
  createNetworkAccumulator,
  createWorkloadBuckets,
  type WorkloadState,
} from '@/features/monitoring/incrementalBucketHelpers';

const makePoint = (overrides: Partial<SimulationMetricPoint> = {}): SimulationMetricPoint => ({
  cpuPercent: 50,
  memoryPercent: 40,
  cpuValue: 500,
  memoryValue: 200,
  cpuRequest: 1000,
  memoryRequest: 512,
  cpuLimit: 1000,
  memoryLimit: 1024,
  isThrottled: false,
  isOOM: false,
  trafficRpm: 100,
  latencyMs: 5,
  replicas: 2,
  minuteIndex: 0,
  tickIndex: 0,
  timestamp: 10_000,
  ...overrides,
});

describe('incrementalChartOutput', () => {
  it('handles missing workload states, empty peaks, and replica fallbacks', () => {
    const deployments: DeploymentSummary[] = [
      { id: 'dep-1', label: 'api', replicas: 2 },
      { id: 'dep-2', label: 'worker', replicas: 0 },
      { id: 'missing', label: 'none', replicas: 0 },
    ];
    const metrics = {
      'dep-1': [makePoint({ cpuPercent: 0, memoryValue: 0, replicas: 0 })],
      'dep-2': [makePoint({ cpuPercent: 0, memoryValue: 0, replicas: 0 })],
    };

    const data = buildIncrementalChartData(
      metrics,
      deployments,
      new Map<string, WorkloadState>(),
      createNetworkAccumulator(),
      24
    );

    expect(data.cpu.series.every((series) => series.data.length === 0)).toBe(true);
    expect(data.memory.series.every((series) => series.data.length === 0)).toBe(true);
    expect(data.replicas.series.map((series) => series.current)).toEqual([2, 1, 1]);
    expect(data.cpu.dynamicMax).toBe(100);
  });

  it('uses overloaded color and present workload buckets', () => {
    const buckets = createWorkloadBuckets();
    addBucketValue(buckets.cpuPercent, 0, 90);
    addBucketValue(buckets.memoryValue, 0, 300);
    addBucketValue(buckets.replicas, 0, 3);
    const workloads = new Map<string, WorkloadState>([
      ['dep-1', { lastTick: 0, lastRawMinute: 0, cycle: 0, maxBucket: 0, buckets }],
    ]);

    const data = buildIncrementalChartData(
      { 'dep-1': [makePoint({ cpuPercent: 90, memoryValue: 300, replicas: 3, isThrottled: true })] },
      [{ id: 'dep-1', label: 'api', replicas: 3 }],
      workloads,
      createNetworkAccumulator(),
      24
    );

    expect(data.cpu.series[0].color).toBe('#ef4444');
    expect(data.cpu.series[0].data).toEqual([90]);
    expect(data.replicas.series[0].data).toEqual([3]);
  });

  it('handles deployments with no replica peak', () => {
    const data = buildIncrementalChartData(
      {},
      [],
      new Map<string, WorkloadState>(),
      createNetworkAccumulator(),
      24
    );

    expect(data.replicas.series).toEqual([]);
  });
});

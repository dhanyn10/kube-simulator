import { describe, it, expect } from 'vitest';
import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary } from '@/features/monitoring/types';
import { createIncrementalChartAggregator } from '@/features/monitoring/incrementalChartAggregator';
import { buildSystemMonitorChartData } from '@/features/monitoring/systemMonitorChartData';

const deployments: DeploymentSummary[] = [
  { id: 'dep-1', label: 'api', replicas: 2 },
  { id: 'dep-2', label: 'worker', replicas: 3 },
];

const makePoint = (
  tick: number,
  cpu: number,
  overrides: Partial<SimulationMetricPoint> = {}
): SimulationMetricPoint => ({
  cpuPercent: cpu,
  memoryPercent: 40,
  cpuValue: cpu * 10,
  memoryValue: 200 + (tick % 300),
  cpuRequest: 1000,
  memoryRequest: 512,
  cpuLimit: 1000,
  memoryLimit: 1024,
  isThrottled: tick % 97 === 0,
  isOOM: tick % 193 === 0,
  trafficRpm: 100 + (tick % 50),
  latencyMs: 5 + (tick % 30),
  replicas: 2 + (tick % 3),
  minuteIndex: tick % 1440,
  tickIndex: tick,
  timestamp: 10_000 + tick,
  ...overrides,
});

const makeSeries = (fromTick: number, toTick: number, offset = 0): SimulationMetricPoint[] => {
  const points: SimulationMetricPoint[] = [];
  for (let tick = fromTick; tick <= toTick; tick++) {
    points.push(makePoint(tick, 20 + ((tick + offset) % 60)));
  }
  return points;
};

const buildMetrics = (
  windowStart: number,
  windowEnd: number,
  keep: number = 1440
): Record<string, SimulationMetricPoint[]> => ({
  'dep-1': makeSeries(windowStart, windowEnd, 0).slice(-keep),
  'dep-2': makeSeries(windowStart, windowEnd, 17).slice(-keep),
});

const expectSameAsLegacy = (
  aggregator: ReturnType<typeof createIncrementalChartAggregator>,
  metrics: Record<string, SimulationMetricPoint[]>,
  interval: '1h' | '5m' | '15m' = '1h'
) => {
  const actual = aggregator.getChartData(metrics, deployments, interval);
  const expected = buildSystemMonitorChartData(metrics, deployments, interval);
  expect(actual).toEqual(expected);
  return actual;
};

describe('IncrementalChartAggregator', () => {
  it('matches the legacy builder on initial build and incremental updates', () => {
    const aggregator = createIncrementalChartAggregator();
    let metrics = buildMetrics(1, 1440);
    expectSameAsLegacy(aggregator, metrics);
    const afterInitial = aggregator.getProcessedPointCount();
    expect(afterInitial).toBe(1440 * 2);

    // Slide the 1440-point payload window forward: only 5 new ticks/workload are folded.
    metrics = buildMetrics(6, 1445);
    expectSameAsLegacy(aggregator, metrics);
    expect(aggregator.getProcessedPointCount() - afterInitial).toBe(10);

    // Cross the midnight rollover and keep sliding.
    metrics = buildMetrics(1436, 2875);
    expectSameAsLegacy(aggregator, metrics);
    expectSameAsLegacy(aggregator, metrics);
  });

  it('handles day cycles, gaps, and new workloads by rebuilding only when needed', () => {
    const aggregator = createIncrementalChartAggregator();
    expectSameAsLegacy(aggregator, buildMetrics(1, 200));
    expectSameAsLegacy(aggregator, buildMetrics(201, 1600));

    // A gap larger than the payload window must reset to the current window.
    expectSameAsLegacy(aggregator, buildMetrics(5000, 6440));

    const withNewWorkload = {
      ...buildMetrics(6441, 6450),
      'dep-3': makeSeries(6441, 6450, 31),
    };
    const actual = aggregator.getChartData(withNewWorkload, [
      ...deployments,
      { id: 'dep-3', label: 'batch', replicas: 1 },
    ], '1h');
    expect(actual).toEqual(buildSystemMonitorChartData(withNewWorkload, [
      ...deployments,
      { id: 'dep-3', label: 'batch', replicas: 1 },
    ], '1h'));
  });

  it('detects workload id replacements of the same size and prunes stale buckets', () => {
    const aggregator = createIncrementalChartAggregator();
    const initial = { 'dep-1': makeSeries(1, 30, 0) };
    expect(aggregator.getChartData(initial, [deployments[0]], '1h'))
      .toEqual(buildSystemMonitorChartData(initial, [deployments[0]], '1h'));

    const replaced = { 'dep-2': makeSeries(31, 60, 17) };
    expect(aggregator.getChartData(replaced, [deployments[1]], '1h'))
      .toEqual(buildSystemMonitorChartData(replaced, [deployments[1]], '1h'));
  });

  it('resets buckets when switching time ranges and matches legacy output', () => {
    const aggregator = createIncrementalChartAggregator();
    const metrics = buildMetrics(1, 900);
    expectSameAsLegacy(aggregator, metrics, '1h');
    expectSameAsLegacy(aggregator, metrics, '5m');
    expectSameAsLegacy(aggregator, metrics, '1h');
    expectSameAsLegacy(aggregator, buildMetrics(901, 920), '15m');
  });

  it('keeps NaN gap layout identical when sparse old buckets are pruned', () => {
    const aggregator = createIncrementalChartAggregator();
    const sparse: SimulationMetricPoint[] = [];
    for (let tick = 0; tick <= 1400; tick += 100) {
      sparse.push(makePoint(tick, 30 + (tick / 100)));
    }
    const sparseMetrics = {
      'dep-1': sparse.map((point) => ({ ...point, minuteIndex: point.tickIndex })),
      'dep-2': sparse.map((point) => ({
        ...point,
        minuteIndex: point.tickIndex,
        cpuPercent: 50,
      })),
    };
    expectSameAsLegacy(aggregator, sparseMetrics, '5m');
    // Add one newer point; the old buckets have already been pruned.
    const nextMetrics = {
      'dep-1': [...sparseMetrics['dep-1'], makePoint(1500, 70)].map((p) => ({
        ...p,
        minuteIndex: p.tickIndex,
      })),
      'dep-2': sparseMetrics['dep-2'],
    };
    const actual = aggregator.getChartData(nextMetrics, deployments, '5m');
    expect(actual).toEqual(buildSystemMonitorChartData(nextMetrics, deployments, '5m'));
  });

  it('reprocesses a replaced last point (values changed without a new tick) and matches the legacy rebuild', () => {
    const aggregator = createIncrementalChartAggregator();
    const metrics = buildMetrics(1, 1440);
    expectSameAsLegacy(aggregator, metrics);

    const lastIndex = metrics['dep-1'].length - 1;
    const lastPoint = metrics['dep-1'][lastIndex];
    lastPoint.cpuPercent = 99;
    lastPoint.memoryValue = 999;
    lastPoint.trafficRpm = 4321;
    lastPoint.latencyMs = 99;

    expectSameAsLegacy(aggregator, metrics);
  });

  it('falls back to the legacy builder for unindexed fixture data', () => {
    const aggregator = createIncrementalChartAggregator();
    const legacyMetrics = {
      'dep-1': [{ cpuPercent: 30, memoryPercent: 20, replicas: 2 }],
      'dep-2': [{ cpuPercent: 50, memoryPercent: 40, replicas: 1 }],
    } as unknown as Record<string, SimulationMetricPoint[]>;
    const actual = aggregator.getChartData(legacyMetrics, deployments, '1h');
    expect(actual).toEqual(buildSystemMonitorChartData(legacyMetrics, deployments, '1h'));
  });

  it('treats a missing minute index on interior points as zero in incremental and rebuild paths', () => {
    const aggregator = createIncrementalChartAggregator();
    const withMissingMiddleMinute = (points: SimulationMetricPoint[]) =>
      points.map((point, index) =>
        index === 1 ? { ...point, minuteIndex: undefined } : point
      );
    const metrics = {
      'dep-1': withMissingMiddleMinute(makeSeries(1, 4, 0)),
      'dep-2': withMissingMiddleMinute(makeSeries(1, 4, 17)),
    };

    expectSameAsLegacy(aggregator, metrics);
  });

  it('handles deployments with missing or empty metric series', () => {
    const aggregator = createIncrementalChartAggregator();
    const missingDep2 = { 'dep-1': makeSeries(1, 3, 0) };
    expectSameAsLegacy(aggregator, missingDep2);

    const emptyDep2 = { 'dep-1': makeSeries(1, 6, 0), 'dep-2': [] };
    const actual = aggregator.getChartData(emptyDep2, deployments, '1h');
    expect(actual).toEqual(buildSystemMonitorChartData(emptyDep2, deployments, '1h'));
  });

  it('falls back to the legacy builder when minute indexes exist but tick indexes are missing', () => {
    const aggregator = createIncrementalChartAggregator();
    const metrics = {
      'dep-1': makeSeries(1, 3, 0).map((point, index) =>
        index === 0 ? { ...point, tickIndex: undefined as unknown as number } : point
      ),
      'dep-2': makeSeries(1, 3, 17),
    };

    const actual = aggregator.getChartData(metrics, deployments, '1h');
    expect(actual).toEqual(buildSystemMonitorChartData(metrics, deployments, '1h'));
  });
});

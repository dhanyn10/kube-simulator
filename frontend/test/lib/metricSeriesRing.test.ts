import { describe, it, expect } from 'vitest';
import {
  METRIC_SERIES_CAPACITY,
  MetricSeriesRing,
  createMetricSeriesRing,
  getMetricSeriesRing,
} from '@/lib/metricSeriesRing';
import { compactMonitorMetrics, MONITOR_METRIC_WINDOW } from '@/lib/monitorMetricsWindow';
import type { SimulationMetricPoint } from '@/types';

const makePoint = (tick: number, cpu: number): SimulationMetricPoint => ({
  cpuPercent: cpu,
  memoryPercent: 40,
  cpuValue: cpu * 2,
  memoryValue: 300,
  cpuRequest: 1000,
  memoryRequest: 512,
  cpuLimit: 1000,
  memoryLimit: 1024,
  isThrottled: tick % 10 === 0,
  isOOM: tick % 17 === 0,
  trafficRpm: 100 + tick,
  latencyMs: 5,
  replicas: 2,
  minuteIndex: tick % 1440,
  tickIndex: tick,
  timestamp: 1000 + tick,
});

describe('MetricSeriesRing', () => {
  it('appends in O(1) without allocating a new array reference', () => {
    const series = createMetricSeriesRing(3);
    const ring = getMetricSeriesRing(series)!;
    expect(series).toBeInstanceOf(Array);

    ring.appendOrReplace(makePoint(1, 10));
    ring.appendOrReplace(makePoint(2, 20));
    ring.appendOrReplace(makePoint(3, 30));
    expect(series).toHaveLength(3);
    expect(series[0].cpuPercent).toBe(10);
    expect(series.at(-1)?.cpuPercent).toBe(30);

    ring.appendOrReplace(makePoint(4, 40));
    expect(series).toHaveLength(3);
    expect(series[0].tickIndex).toBe(2);
    expect(series.at(-1)?.tickIndex).toBe(4);
    expect(series.map((p) => p.cpuPercent)).toEqual([20, 30, 40]);
    expect(series.slice(-2).map((p) => p.tickIndex)).toEqual([3, 4]);
  });

  it('replaces the last point when the minute repeats and preserves optional fields', () => {
    const ring = new MetricSeriesRing(4);
    const point = makePoint(5, 10);
    ring.appendOrReplace(point);
    ring.appendOrReplace({ ...point, cpuPercent: 55, isThrottled: true });
    expect(ring).toHaveLength(1);
    expect(ring.getPoint(0)).toMatchObject({ cpuPercent: 55, isThrottled: true, tickIndex: 5 });

    const proxy = createMetricSeriesRing(4);
    getMetricSeriesRing(proxy)!.appendOrReplace({
      cpuPercent: 1,
      memoryPercent: 2,
      cpuValue: 3,
      memoryValue: 4,
      cpuLimit: 5,
      memoryLimit: 6,
      isThrottled: false,
      isOOM: false,
    });
    const stored = proxy[0];
    expect(stored.cpuRequest).toBeUndefined();
    expect(stored.tickIndex).toBeUndefined();
    expect(stored.minuteIndex).toBeUndefined();
    expect(ring.maxCapacity).toBe(4);
  });

  it('returns undefined for invalid logical indexes', () => {
    const ring = new MetricSeriesRing(3);
    ring.appendOrReplace(makePoint(1, 10));
    expect(ring.getPoint(-1)).toBeUndefined();
    expect(ring.getPoint(1.5)).toBeUndefined();
    expect(ring.getPoint(3)).toBeUndefined();
    expect(ring.getPoint(0)?.tickIndex).toBe(1);
  });

  it('seeds from a plain array using only the newest capacity items', () => {
    const ring = new MetricSeriesRing(3);
    ring.seed([makePoint(1, 1), makePoint(2, 2), makePoint(3, 3), makePoint(4, 4)]);
    expect(ring).toHaveLength(3);
    expect(ring.toArray().map((p) => p.tickIndex)).toEqual([2, 3, 4]);
  });

  it('keeps 2880 points and compacts only the IPC window to 1440', () => {
    const series = createMetricSeriesRing(METRIC_SERIES_CAPACITY);
    const ring = getMetricSeriesRing(series)!;
    for (let tick = 1; tick <= 3000; tick++) {
      ring.appendOrReplace(makePoint(tick, tick % 100));
    }
    expect(series).toHaveLength(2880);
    expect(series[0].tickIndex).toBe(121);
    expect(series.at(-1)?.tickIndex).toBe(3000);

    const compact = compactMonitorMetrics({ dep: series });
    expect(compact.dep).toHaveLength(MONITOR_METRIC_WINDOW);
    expect(compact.dep[0]).toBeDefined();
    expect(compact.dep[0].tickIndex).toBe(1561);
    expect(compact.dep.at(-1)?.tickIndex).toBe(3000);
    expect(series).toHaveLength(2880);
  });

  it('ignores empty seeds and exposes JSON serialization on the array proxy', () => {
    const ring = new MetricSeriesRing(2);
    ring.seed([]);
    expect(ring).toHaveLength(0);

    const proxy = createMetricSeriesRing(3);
    getMetricSeriesRing(proxy)!.appendOrReplace(makePoint(1, 10));

    expect((proxy as SimulationMetricPoint[] & { toJSON: () => SimulationMetricPoint[] }).toJSON())
      .toEqual([expect.objectContaining({ tickIndex: 1, cpuPercent: 10 })]);
    expect(getMetricSeriesRing([])).toBeNull();
    expect(getMetricSeriesRing(null)).toBeNull();
    expect(getMetricSeriesRing('not-an-object')).toBeNull();
  });
});

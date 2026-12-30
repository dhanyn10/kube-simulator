import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Node } from '@xyflow/react';
import type { SimulationMetricPoint } from '@/store/types';
import {
  MockBackendGateway,
  resetBackendGateway,
  setBackendGateway,
} from '@/gateway';
import {
  captureMetricHistory,
  flushMetricHistory,
  flushSimulationMetricHistory,
  beginSimulationMetricRun,
  resetMetricHistoryRecorder,
  METRIC_HISTORY_FLUSH_INTERVAL_MS,
} from '@/features/simulation/metricHistoryRecorder';
import {
  calculateResourceMetrics,
  MAX_IN_MEMORY_METRIC_POINTS,
} from '@/features/simulation/simulationTrafficMetrics';

const point = (tickIndex: number, cpuPercent: number): SimulationMetricPoint => ({
  cpuPercent,
  memoryPercent: 40,
  cpuValue: cpuPercent,
  memoryValue: 400,
  cpuRequest: 1000,
  memoryRequest: 1000,
  cpuLimit: 1000,
  memoryLimit: 1000,
  isThrottled: false,
  isOOM: false,
  trafficRpm: 100,
  latencyMs: 10,
  replicas: 2,
  minuteIndex: tickIndex % 1440,
  tickIndex,
  timestamp: 1000 + tickIndex,
});

describe('metricHistoryRecorder', () => {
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

  it('buffers one point per workload tick and flushes a compact batch', async () => {
    const recordSpy = vi.spyOn(gateway, 'recordSimulationMetricBatch');

    captureMetricHistory({ 'dep-1': [point(1, 10)] });
    captureMetricHistory({ 'dep-1': [point(1, 99), point(2, 20)] });
    // Fixtures without tickIndex and older ticks must be ignored.
    captureMetricHistory({
      'dep-old': [{ cpuPercent: 50, memoryPercent: 10 } as SimulationMetricPoint],
    });
    captureMetricHistory({ 'dep-1': [point(1, 5)] });

    expect(recordSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(METRIC_HISTORY_FLUSH_INTERVAL_MS);

    expect(recordSpy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(recordSpy.mock.calls[0][0]);
    expect(payload.runId).toMatch(/^run-/);
    expect(payload.points).toHaveLength(2);
    expect(payload.points[0]).toMatchObject({
      workloadId: 'dep-1',
      tickIndex: 1,
      cpuPercent: 10,
      replicas: 2,
    });
    expect(payload.points[1].tickIndex).toBe(2);

    const persisted = JSON.parse(await gateway.getSimulationMetricHistory(payload.runId));
    expect(persisted).toHaveLength(2);
  });

  it('flushes old pending points with the previous run id when a new run starts', async () => {
    const recordSpy = vi.spyOn(gateway, 'recordSimulationMetricBatch');

    captureMetricHistory({ 'dep-1': [point(5, 30)] });
    beginSimulationMetricRun();
    const oldRunPayload = JSON.parse(recordSpy.mock.calls[0][0]);
    expect(oldRunPayload.points).toHaveLength(1);

    captureMetricHistory({ 'dep-1': [point(5, 70)] });
    await flushMetricHistory();

    const newRunPayload = JSON.parse(recordSpy.mock.calls[1][0]);
    expect(newRunPayload.runId).not.toBe(oldRunPayload.runId);
    expect(newRunPayload.points[0].cpuPercent).toBe(70);
  });

  it('flushes the backend queue after sending buffered points', async () => {
    const recordSpy = vi.spyOn(gateway, 'recordSimulationMetricBatch');
    const flushSpy = vi.spyOn(gateway, 'flushSimulationMetricHistory');

    captureMetricHistory({ 'dep-1': [point(1, 10)] });
    await expect(flushSimulationMetricHistory()).resolves.toBe(true);
    expect(recordSpy).toHaveBeenCalledTimes(1);
    expect(flushSpy).toHaveBeenCalledTimes(1);

    await expect(flushSimulationMetricHistory()).resolves.toBe(true);
    expect(flushSpy).toHaveBeenCalledTimes(2);
  });

  it('returns false when the backend batch call rejects and clears pending', async () => {
    vi.spyOn(gateway, 'recordSimulationMetricBatch').mockRejectedValueOnce(new Error('offline'));
    captureMetricHistory({ 'dep-1': [point(1, 10)] });
    await expect(flushMetricHistory()).resolves.toBe(false);
    await expect(flushMetricHistory()).resolves.toBe(true);
  });

  it('flushes immediately when the buffer reaches its maximum and defaults missing minuteIndex', () => {
    const recordSpy = vi.spyOn(gateway, 'recordSimulationMetricBatch');
    const metrics: Record<string, SimulationMetricPoint[]> = {};
    for (let i = 0; i < 600; i += 1) {
      const p = { ...point(i + 1, 10), minuteIndex: undefined };
      metrics[`workload-${i}`] = [p];
    }

    captureMetricHistory(metrics);

    expect(recordSpy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(recordSpy.mock.calls[0][0]);
    expect(payload.points).toHaveLength(600);
    expect(payload.points[0]).toMatchObject({ minuteIndex: 0, tickIndex: 1 });
  });

  it('returns false when the backend queue flush rejects', async () => {
    vi.spyOn(gateway, 'flushSimulationMetricHistory').mockRejectedValueOnce(new Error('queue flush failed'));
    await expect(flushSimulationMetricHistory()).resolves.toBe(false);
  });

  it('keeps a two-day (2880 point) ring and replaces the oldest point on overflow', () => {
    const dep = { id: 'dep-cap', position: { x: 0, y: 0 }, data: { image: 'nginx:latest' } } as Node;
    const existing = Array.from({ length: MAX_IN_MEMORY_METRIC_POINTS }, (_, i) => ({
      cpuPercent: i,
      memoryPercent: 0,
      cpuValue: 0,
      memoryValue: 0,
      cpuLimit: 0,
      memoryLimit: 0,
      isThrottled: false,
      isOOM: false,
      minuteIndex: i % 1440,
      tickIndex: i + 1,
    }));
    const ctx = { ticks: 2000, newMetrics: { 'dep-cap': existing } } as any;

    calculateResourceMetrics(dep, 100, ctx);

    const series = ctx.newMetrics['dep-cap'];
    expect(MAX_IN_MEMORY_METRIC_POINTS).toBe(2880);
    expect(series).toHaveLength(MAX_IN_MEMORY_METRIC_POINTS);
    expect(series[0].tickIndex).toBe(2);
    expect(series.at(-1)?.tickIndex).toBe(2000);
  });
});

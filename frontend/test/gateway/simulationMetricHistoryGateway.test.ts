import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MockBackendGateway,
  WailsBackendGateway,
  resetBackendGateway,
} from '@/gateway';

const batchPayload = (runId: string) => JSON.stringify({
  runId,
  points: [
    { workloadId: 'dep-1', tickIndex: 1, cpuPercent: 10 },
    { workloadId: 'dep-1', tickIndex: 1, cpuPercent: 99 },
    { workloadId: 'dep-1', tickIndex: 2, cpuPercent: 20 },
  ],
});

describe('simulation metric history gateway operations', () => {
  beforeEach(() => {
    resetBackendGateway();
    delete (globalThis as any).go;
  });

  it('records deduplicated points in MockBackendGateway and supports aliases', async () => {
    const mock = new MockBackendGateway();
    await expect(mock.recordSimulationMetricBatch(batchPayload('run-1'))).resolves.toBe(true);
    await expect(mock.RecordSimulationMetricBatch(batchPayload('run-1'))).resolves.toBe(true);
    await expect(mock.FlushSimulationMetricHistory()).resolves.toBe(true);

    const rows = JSON.parse(await mock.GetSimulationMetricHistory('run-1'));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ runId: 'run-1', workloadId: 'dep-1', tickIndex: 1, cpuPercent: 10 });

    const limited = JSON.parse(await mock.getSimulationMetricHistory('run-1', 1));
    expect(limited).toHaveLength(1);
    await expect(mock.recordSimulationMetricBatch('not-json')).resolves.toBe(false);
    await expect(mock.recordSimulationMetricBatch(JSON.stringify({ runId: '', points: [] }))).resolves.toBe(false);
  });

  it('delegates Wails IPC calls to the app backend', async () => {
    const appMock = {
      RecordSimulationMetricBatch: vi.fn().mockResolvedValue(true),
      FlushSimulationMetricHistory: vi.fn().mockResolvedValue(true),
      GetSimulationMetricHistory: vi.fn().mockResolvedValue('[{"tickIndex":1}]'),
      QuerySimulationMetricHistory: vi.fn().mockResolvedValue('{"mode":"raw","total":1}'),
    };
    (globalThis as any).go = { main: { App: appMock } };
    const gw = new WailsBackendGateway();

    await expect(gw.recordSimulationMetricBatch('{}')).resolves.toBe(true);
    expect(appMock.RecordSimulationMetricBatch).toHaveBeenCalledWith('{}');
    await expect(gw.flushSimulationMetricHistory()).resolves.toBe(true);
    expect(appMock.FlushSimulationMetricHistory).toHaveBeenCalled();
    await expect(gw.getSimulationMetricHistory('run-1', 5)).resolves.toBe('[{"tickIndex":1}]');
    expect(appMock.GetSimulationMetricHistory).toHaveBeenCalledWith('run-1', 5);
    await expect(gw.querySimulationMetricHistory('{"runId":"run-1"}')).resolves.toBe('{"mode":"raw","total":1}');
    expect(appMock.QuerySimulationMetricHistory).toHaveBeenCalledWith('{"runId":"run-1"}');
  });

  it('supports raw range pagination and downsampled aggregates in mock queries', async () => {
    const mock = new MockBackendGateway();
    const points = [
      { workloadId: 'dep-1', tickIndex: 1, timestamp: 100, cpuPercent: 10, memoryPercent: 20, cpuValue: 100, memoryValue: 200, trafficRpm: 100, latencyMs: 10, replicas: 2, isThrottled: false, isOOM: false },
      { workloadId: 'dep-1', tickIndex: 2, timestamp: 200, cpuPercent: 30, memoryPercent: 40, cpuValue: 300, memoryValue: 400, trafficRpm: 300, latencyMs: 30, replicas: 2, isThrottled: true, isOOM: false },
      { workloadId: 'dep-1', tickIndex: 3, timestamp: 300, cpuPercent: 20, memoryPercent: 30, cpuValue: 200, memoryValue: 300, trafficRpm: 200, latencyMs: 20, replicas: 4, isThrottled: false, isOOM: false },
      { workloadId: 'dep-1', tickIndex: 4, timestamp: 400, cpuPercent: 40, memoryPercent: 50, cpuValue: 400, memoryValue: 500, trafficRpm: 400, latencyMs: 40, replicas: 6, isThrottled: false, isOOM: true },
      { workloadId: 'dep-2', tickIndex: 2, timestamp: 210, cpuPercent: 5, memoryPercent: 10, cpuValue: 50, memoryValue: 100, trafficRpm: 50, latencyMs: 5, replicas: 1, isThrottled: false, isOOM: false },
    ];
    await mock.recordSimulationMetricBatch(JSON.stringify({ runId: 'run-q', points }));

    const raw = JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      runId: 'run-q', workloadId: 'dep-1', fromTick: 2, toTick: 3, limit: 1,
    })));
    expect(raw.mode).toBe('raw');
    expect(raw.total).toBe(2);
    expect(raw.points[0].tickIndex).toBe(2);
    expect(raw.hasMore).toBe(true);

    const rawNext = JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      runId: 'run-q', workloadId: 'dep-1', fromTick: 2, toTick: 3, limit: 1, offset: 1,
    })));
    expect(rawNext.points[0].tickIndex).toBe(3);
    expect(rawNext.hasMore).toBe(false);

    const agg = JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      runId: 'run-q', workloadId: 'dep-1', fromTick: 1, toTick: 4, bucketSize: 2,
    })));
    expect(agg.mode).toBe('aggregated');
    expect(agg.total).toBe(3);
    expect(agg.buckets).toHaveLength(3);
    expect(agg.buckets[1]).toMatchObject({
      bucketIndex: 1,
      bucketStartTick: 2,
      bucketEndTick: 3,
      sampleCount: 2,
      cpuPercentAvg: 25,
      cpuPercentMin: 20,
      cpuPercentMax: 30,
      isThrottled: true,
      isOOM: false,
    });
    expect(agg.buckets[2]).toMatchObject({ bucketIndex: 2, sampleCount: 1, isOOM: true });

    const allWorkloads = JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      runId: 'run-q', bucketSize: 2, limit: 1, offset: 1,
    })));
    expect(allWorkloads.total).toBe(4);
    expect(allWorkloads.hasMore).toBe(true);
    expect(allWorkloads.buckets[0]).toMatchObject({ workloadId: 'dep-1', bucketIndex: 1 });

    const inverted = JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      runId: 'run-q', fromTick: 5, toTick: 1, bucketSize: 2,
    })));
    expect(inverted.total).toBe(0);
    expect(JSON.parse(await mock.querySimulationMetricHistory('not-json')).error).toBeDefined();
    expect(JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      runId: 'run-q', bucketSize: -1,
    }))).error).toBeDefined();
  });

  it('resolves the latest persisted run when latest is requested without a run id', async () => {
    const mock = new MockBackendGateway();
    await mock.recordSimulationMetricBatch(JSON.stringify({
      runId: 'run-old',
      points: [{ workloadId: 'dep-1', tickIndex: 1, timestamp: 100, cpuPercent: 10 }],
    }));
    await mock.recordSimulationMetricBatch(JSON.stringify({
      runId: 'run-new',
      points: [{ workloadId: 'dep-2', tickIndex: 2, timestamp: 300, cpuPercent: 40 }],
    }));

    const latest = JSON.parse(await mock.querySimulationMetricHistory(JSON.stringify({
      latest: true, limit: 10,
    })));
    expect(latest.runId).toBe('run-new');
    expect(latest.total).toBe(1);
    expect(latest.points[0].workloadId).toBe('dep-2');

    const empty = JSON.parse(await new MockBackendGateway().querySimulationMetricHistory(
      JSON.stringify({ latest: true })
    ));
    expect(empty.runId).toBe('');
    expect(empty.total).toBe(0);
  });

  it('falls back safely when Wails methods are missing or fail', async () => {
    const warnSpy = vi.spyOn((await import('@/features/logging/logger')).logger, 'warn').mockImplementation(() => {});
    (globalThis as any).go = {
      main: {
        App: {
          RecordSimulationMetricBatch: vi.fn().mockRejectedValue(new Error('offline')),
          FlushSimulationMetricHistory: vi.fn().mockRejectedValue(new Error('offline')),
          GetSimulationMetricHistory: vi.fn().mockRejectedValue(new Error('offline')),
          QuerySimulationMetricHistory: vi.fn().mockRejectedValue(new Error('offline')),
        },
      },
    };
    const gw = new WailsBackendGateway();
    await expect(gw.recordSimulationMetricBatch('{}')).resolves.toBe(false);
    await expect(gw.flushSimulationMetricHistory()).resolves.toBe(false);
    await expect(gw.getSimulationMetricHistory('run-1')).resolves.toBe('[]');
    await expect(gw.querySimulationMetricHistory('{}')).resolves.toContain('"total":0');
    expect(warnSpy).toHaveBeenCalledTimes(4);

    delete (globalThis as any).go;
    await expect(gw.recordSimulationMetricBatch('{}')).resolves.toBe(true);
    await expect(gw.flushSimulationMetricHistory()).resolves.toBe(true);
    await expect(gw.getSimulationMetricHistory('run-1')).resolves.toBe('[]');
    await expect(gw.querySimulationMetricHistory('{}')).resolves.toContain('"total":0');
  });
});

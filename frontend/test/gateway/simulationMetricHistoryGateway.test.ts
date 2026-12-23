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
    };
    (globalThis as any).go = { main: { App: appMock } };
    const gw = new WailsBackendGateway();

    await expect(gw.recordSimulationMetricBatch('{}')).resolves.toBe(true);
    expect(appMock.RecordSimulationMetricBatch).toHaveBeenCalledWith('{}');
    await expect(gw.flushSimulationMetricHistory()).resolves.toBe(true);
    expect(appMock.FlushSimulationMetricHistory).toHaveBeenCalled();
    await expect(gw.getSimulationMetricHistory('run-1', 5)).resolves.toBe('[{"tickIndex":1}]');
    expect(appMock.GetSimulationMetricHistory).toHaveBeenCalledWith('run-1', 5);
  });

  it('falls back safely when Wails methods are missing or fail', async () => {
    const warnSpy = vi.spyOn((await import('@/features/logging/logger')).logger, 'warn').mockImplementation(() => {});
    (globalThis as any).go = {
      main: {
        App: {
          RecordSimulationMetricBatch: vi.fn().mockRejectedValue(new Error('offline')),
          FlushSimulationMetricHistory: vi.fn().mockRejectedValue(new Error('offline')),
          GetSimulationMetricHistory: vi.fn().mockRejectedValue(new Error('offline')),
        },
      },
    };
    const gw = new WailsBackendGateway();
    await expect(gw.recordSimulationMetricBatch('{}')).resolves.toBe(false);
    await expect(gw.flushSimulationMetricHistory()).resolves.toBe(false);
    await expect(gw.getSimulationMetricHistory('run-1')).resolves.toBe('[]');
    expect(warnSpy).toHaveBeenCalledTimes(3);

    delete (globalThis as any).go;
    await expect(gw.recordSimulationMetricBatch('{}')).resolves.toBe(true);
    await expect(gw.flushSimulationMetricHistory()).resolves.toBe(true);
    await expect(gw.getSimulationMetricHistory('run-1')).resolves.toBe('[]');
  });
});

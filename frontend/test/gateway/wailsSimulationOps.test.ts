import { describe, it, expect, vi, afterEach } from 'vitest';
import { wailsSimulationOps } from '@/gateway/wailsSimulationOps';
import { logger } from '@/features/logging/logger';

describe('wailsSimulationOps metric history fallbacks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to empty JSON when metric history bindings return empty values', async () => {
    const ctx = {
      app: {
        GetSimulationMetricHistory: vi.fn().mockResolvedValue(''),
        QuerySimulationMetricHistory: vi.fn().mockResolvedValue(''),
      },
      emitEvent: vi.fn(),
    } as any;

    await expect(wailsSimulationOps.getSimulationMetricHistory(ctx, 'run-1')).resolves.toBe('[]');
    await expect(wailsSimulationOps.querySimulationMetricHistory(ctx, '{}')).resolves.toBe('{}');
  });

  it('clears metric history through the binding and handles failures', async () => {
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const ctx = {
      app: {
        ClearSimulationMetricHistory: vi.fn().mockResolvedValue(true),
      },
      emitEvent: vi.fn(),
    } as any;

    await expect(wailsSimulationOps.clearSimulationMetricHistory(ctx)).resolves.toBe(true);
    expect(ctx.app.ClearSimulationMetricHistory).toHaveBeenCalledTimes(1);

    ctx.app.ClearSimulationMetricHistory.mockRejectedValueOnce(new Error('clear failed'));
    await expect(wailsSimulationOps.clearSimulationMetricHistory(ctx)).resolves.toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      '[WailsBackendGateway] ClearSimulationMetricHistory failed:',
      expect.any(Error)
    );

    await expect(
      wailsSimulationOps.clearSimulationMetricHistory({ app: {}, emitEvent: vi.fn() } as any)
    ).resolves.toBe(true);
  });
});

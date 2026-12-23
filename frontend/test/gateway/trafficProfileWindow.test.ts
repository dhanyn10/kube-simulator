import { describe, it, expect, vi, afterEach } from 'vitest';
import { WailsBackendGateway } from '@/gateway/WailsBackendGateway';

describe('Traffic Profile detached window gateway operations', () => {
  const originalOpen = globalThis.open;

  afterEach(() => {
    delete (globalThis as any).go;
    globalThis.open = originalOpen;
    vi.restoreAllMocks();
  });

  it('delegates open/close to Wails app bindings when available', async () => {
    const openMock = vi.fn().mockResolvedValue(true);
    const closeMock = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = {
      main: { App: { OpenTrafficProfileWindow: openMock, CloseTrafficProfileWindow: closeMock } },
    };

    const gateway = new WailsBackendGateway();
    await expect(gateway.openTrafficProfileWindow()).resolves.toBe(true);
    await expect(gateway.closeTrafficProfileWindow()).resolves.toBe(true);
    expect(openMock).toHaveBeenCalledTimes(1);
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to a browser popup with mode=traffic-profile when bindings are unavailable', async () => {
    (globalThis as any).go = { main: { App: {} } };
    const openSpy = vi.fn().mockReturnValue({ focus: vi.fn() });
    globalThis.open = openSpy as any;

    const gateway = new WailsBackendGateway();
    await expect(gateway.openTrafficProfileWindow()).resolves.toBe(true);
    expect(openSpy.mock.calls[0][1]).toBe('traffic-profile');
    expect(openSpy.mock.calls[0][0]).toContain('mode=traffic-profile');
    const expectedHeight = Math.max(1, Math.round((globalThis.screen?.height || 1080) / 2));
    expect(openSpy.mock.calls[0][2]).toContain(`height=${expectedHeight}`);
    await expect(gateway.closeTrafficProfileWindow()).resolves.toBe(false);
  });

  it('returns false when popup opening fails or throws', async () => {
    (globalThis as any).go = { main: { App: {} } };
    const gateway = new WailsBackendGateway();

    globalThis.open = vi.fn().mockReturnValue(null) as any;
    await expect(gateway.openTrafficProfileWindow()).resolves.toBe(false);

    globalThis.open = (() => {
      throw new Error('popup blocked');
    }) as any;
    await expect(gateway.openTrafficProfileWindow()).resolves.toBe(false);
  });
});

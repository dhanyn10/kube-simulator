import { describe, it, expect, vi, afterEach } from 'vitest';
import { WailsBackendGateway } from '@/gateway/WailsBackendGateway';
import { calculateTrafficProfilePopupBounds } from '@/gateway/wailsChildWindowOps';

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
    const focusSpy = vi.fn();
    const openSpy = vi.fn().mockReturnValue({ focus: focusSpy });
    globalThis.open = openSpy as any;

    const gateway = new WailsBackendGateway();
    await expect(gateway.openTrafficProfileWindow()).resolves.toBe(true);
    expect(openSpy.mock.calls[0][1]).toBe('traffic-profile');
    expect(openSpy.mock.calls[0][0]).toContain('mode=traffic-profile');
    const expectedHeight = Math.max(1, Math.round((globalThis.screen?.height || 1080) / 2));
    expect(openSpy.mock.calls[0][2]).toContain(`height=${expectedHeight}`);
    expect(focusSpy).toHaveBeenCalled();
    await expect(gateway.closeTrafficProfileWindow()).resolves.toBe(false);
  });

  it('keeps the popup open result when focus throws', async () => {
    (globalThis as any).go = { main: { App: {} } };
    globalThis.open = vi.fn().mockReturnValue({
      focus: () => { throw new Error('focus unavailable'); },
    }) as any;

    const gateway = new WailsBackendGateway();
    await expect(gateway.openTrafficProfileWindow()).resolves.toBe(true);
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

  it('computes half-height bounds on the active monitor using DIP dimensions', () => {
    // Secondary monitor at a DPI-scaled 1440x900 DIP with a 40px taskbar and an
    // offset origin (e.g. monitor placed to the right of the primary screen).
    const bounds = calculateTrafficProfilePopupBounds({
      width: 1440,
      height: 900,
      availWidth: 1440,
      availHeight: 860,
      availLeft: 1920,
      availTop: 0,
    });
    expect(bounds).toEqual({ width: 980, height: 450, left: 1920 + 230, top: 205 });
  });

  it('clamps popup width to narrow monitors and falls back when screen is missing', () => {
    expect(calculateTrafficProfilePopupBounds({ width: 800, height: 600, availWidth: 800, availHeight: 560 }))
      .toEqual({ width: 800, height: 300, left: 0, top: 130 });
    expect(calculateTrafficProfilePopupBounds(undefined))
      .toEqual({ width: 980, height: 540, left: 470, top: 270 });
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { wailsChildWindowOps } from '@/gateway/wailsChildWindowOps';
import { logger } from '@/features/logging/logger';

describe('wailsChildWindowOps error and fallback paths', () => {
  const originalOpen = globalThis.open;

  afterEach(() => {
    globalThis.open = originalOpen;
    vi.restoreAllMocks();
  });

  it('logs native open/close failures and falls back to browser popups', async () => {
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const focus = vi.fn();
    const openSpy = vi.fn().mockReturnValue({ focus });
    globalThis.open = openSpy as any;
    const ctx = {
      app: {
        OpenSidebarWindow: vi.fn().mockRejectedValue(new Error('sidebar open failed')),
        CloseSidebarWindow: vi.fn().mockRejectedValue(new Error('sidebar close failed')),
        OpenTerminalWindow: vi.fn().mockRejectedValue(new Error('terminal open failed')),
        CloseTerminalWindow: vi.fn().mockRejectedValue(new Error('terminal close failed')),
        OpenTrafficProfileWindow: vi.fn().mockRejectedValue(new Error('traffic open failed')),
        CloseTrafficProfileWindow: vi.fn().mockRejectedValue(new Error('traffic close failed')),
      },
    } as any;

    await expect(wailsChildWindowOps.openSidebarWindow(ctx, 'left')).resolves.toBe(true);
    await expect(wailsChildWindowOps.closeSidebarWindow(ctx, 'left')).resolves.toBe(false);
    await expect(wailsChildWindowOps.openTerminalWindow(ctx)).resolves.toBe(true);
    await expect(wailsChildWindowOps.closeTerminalWindow(ctx)).resolves.toBe(false);
    await expect(wailsChildWindowOps.openTrafficProfileWindow(ctx)).resolves.toBe(true);
    await expect(wailsChildWindowOps.closeTrafficProfileWindow(ctx)).resolves.toBe(false);

    expect(openSpy).toHaveBeenCalledTimes(3);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(6);
  });

  it('falls back to popups when native terminal and traffic window bindings resolve false', async () => {
    const openSpy = vi.fn().mockReturnValue({ focus: vi.fn() });
    globalThis.open = openSpy as any;
    const ctx = {
      app: {
        OpenTerminalWindow: vi.fn().mockResolvedValue(false),
        OpenTrafficProfileWindow: vi.fn().mockResolvedValue(false),
      },
    } as any;

    await expect(wailsChildWindowOps.openTerminalWindow(ctx)).resolves.toBe(true);
    await expect(wailsChildWindowOps.openTrafficProfileWindow(ctx)).resolves.toBe(true);
    expect(openSpy).toHaveBeenCalledTimes(2);
  });
});

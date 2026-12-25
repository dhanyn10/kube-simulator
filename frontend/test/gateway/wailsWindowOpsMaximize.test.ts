import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WailsBackendGateway } from '@/gateway/WailsBackendGateway';

const enableDesktopMode = () => {
  (globalThis as any).chrome = { webview: { postMessage: () => {} } };
};

const createRuntimeWindow = (overrides: Record<string, unknown> = {}) => ({
  Position: vi.fn().mockResolvedValue({ x: 120, y: 80 }),
  Size: vi.fn().mockResolvedValue({ width: 980, height: 540 }),
  GetScreen: vi.fn().mockResolvedValue({
    WorkArea: { X: 0, Y: 0, Width: 1920, Height: 1040 },
  }),
  SetPosition: vi.fn().mockResolvedValue(undefined),
  SetSize: vi.fn().mockResolvedValue(undefined),
  ToggleMaximise: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

describe('Wails window maximize bounds', () => {
  beforeEach(() => {
    enableDesktopMode();
  });

  afterEach(() => {
    delete (globalThis as any).chrome;
    delete (globalThis as any).wails;
    delete (globalThis as any).go;
  });

  it('expands only the height to the work area and restores the saved bounds', async () => {
    const runtimeWin = createRuntimeWindow();
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenCalledWith(120, 0);
    expect(runtimeWin.SetSize).toHaveBeenCalledWith(980, 1040);
    expect(runtimeWin.ToggleMaximise).not.toHaveBeenCalled();

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenLastCalledWith(120, 80);
    expect(runtimeWin.SetSize).toHaveBeenLastCalledWith(980, 540);
    expect(runtimeWin.ToggleMaximise).not.toHaveBeenCalled();
  });

  it('supports lowercase fields and screen size fallbacks when work area is missing', async () => {
    const runtimeWin = createRuntimeWindow({
      Position: vi.fn().mockResolvedValue({ X: 50, Y: 60 }),
      Size: vi.fn().mockResolvedValue({ Width: 800, Height: 500 }),
      GetScreen: vi.fn().mockResolvedValue({
        X: 1,
        Y: 2,
        Size: { Width: 1280, Height: 720 },
      }),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenCalledWith(50, 2);
    expect(runtimeWin.SetSize).toHaveBeenCalledWith(800, 720);

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenLastCalledWith(50, 60);
    expect(runtimeWin.SetSize).toHaveBeenLastCalledWith(800, 500);
  });

  it('uses lowercase work area fields when present', async () => {
    const runtimeWin = createRuntimeWindow({
      GetScreen: vi.fn().mockResolvedValue({
        WorkArea: { x: 10, y: 20, width: 1366, height: 768 },
      }),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenCalledWith(120, 20);
    expect(runtimeWin.SetSize).toHaveBeenCalledWith(980, 768);

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenLastCalledWith(120, 80);
    expect(runtimeWin.SetSize).toHaveBeenLastCalledWith(980, 540);
  });

  it('uses lowercase screen height and zero origin when screen coordinates are missing', async () => {
    const runtimeWin = createRuntimeWindow({
      GetScreen: vi.fn().mockResolvedValue({
        Size: { width: 1024, height: 640 },
      }),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenCalledWith(120, 0);
    expect(runtimeWin.SetSize).toHaveBeenCalledWith(980, 640);

    await gateway.maximizeWindow();
    expect(runtimeWin.SetPosition).toHaveBeenLastCalledWith(120, 80);
    expect(runtimeWin.SetSize).toHaveBeenLastCalledWith(980, 540);
  });

  it('falls back to ToggleMaximise when the screen is missing or has no dimensions', async () => {
    const runtimeWin = createRuntimeWindow({
      GetScreen: vi.fn().mockResolvedValue(null),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await expect(gateway.maximizeWindow()).resolves.toBeUndefined();
    expect(runtimeWin.ToggleMaximise).toHaveBeenCalledTimes(1);

    const runtimeWinNoSize = createRuntimeWindow({
      GetScreen: vi.fn().mockResolvedValue({ WorkArea: {} }),
    });
    (globalThis as any).wails = { Window: runtimeWinNoSize };
    const gatewayNoSize = new WailsBackendGateway();

    await expect(gatewayNoSize.maximizeWindow()).resolves.toBeUndefined();
    expect(runtimeWinNoSize.ToggleMaximise).toHaveBeenCalledTimes(1);
  });

  it('falls back to ToggleMaximise when runtime bounds cannot be read', async () => {
    const runtimeWin = createRuntimeWindow({
      Position: vi.fn().mockRejectedValue(new Error('position unavailable')),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await expect(gateway.maximizeWindow()).resolves.toBeUndefined();
    expect(runtimeWin.ToggleMaximise).toHaveBeenCalledTimes(1);
    expect(runtimeWin.SetPosition).not.toHaveBeenCalled();
    expect(runtimeWin.SetSize).not.toHaveBeenCalled();
  });

  it('falls back to ToggleMaximise when runtime returns empty bounds', async () => {
    const runtimeWin = createRuntimeWindow({
      Position: vi.fn().mockResolvedValue({ x: 1, y: 2 }),
      Size: vi.fn().mockResolvedValue(null),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await expect(gateway.maximizeWindow()).resolves.toBeUndefined();
    expect(runtimeWin.ToggleMaximise).toHaveBeenCalledTimes(1);
  });

  it('falls back to ToggleMaximise when reading the screen throws', async () => {
    const runtimeWin = createRuntimeWindow({
      GetScreen: vi.fn().mockRejectedValue(new Error('screen unavailable')),
    });
    (globalThis as any).wails = { Window: runtimeWin };
    const gateway = new WailsBackendGateway();

    await expect(gateway.maximizeWindow()).resolves.toBeUndefined();
    expect(runtimeWin.ToggleMaximise).toHaveBeenCalledTimes(1);
    expect(runtimeWin.SetPosition).not.toHaveBeenCalled();
  });
});

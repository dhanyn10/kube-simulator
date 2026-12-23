import type { WailsGatewayContext } from './wailsGatewayContext';
import { appBindings, wailsApp } from './wailsGatewayTarget';
import { logger } from '@/features/logging/logger';

async function openSimulationWindow(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.OpenSimulationWindow === 'function') {
    try {
      const res = await ctx.app.OpenSimulationWindow();
      if (res) return true;
    } catch {
      // Fallback for browser popup
    }
  }
  const width = 900;
  const height = 650;
  const screenW = globalThis.screen?.width || 1920;
  const screenH = globalThis.screen?.height || 1080;
  const left = Math.round((screenW - width) / 2);
  const top = Math.round((screenH - height) / 2);

  try {
    const win = globalThis.open?.(
      `${globalThis.location.origin}${globalThis.location.pathname}?mode=monitoring`,
      'simulation-monitoring',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    return Boolean(win);
  } catch {
    return false;
  }
}

/**
 * Opens the developer tools in a new window via the backend binding.
 *
 * Tries the resolved Wails app target first, then the generated bindings
 * directly so it also works when the legacy `go` global is stale or absent.
 * Failures are logged and swallowed so the menu action never throws.
 */
async function openDevTools(ctx: WailsGatewayContext): Promise<void> {
  const sources = [ctx.app, appBindings, wailsApp];
  for (const source of sources) {
    if (source && typeof source.OpenDevTools === 'function') {
      try {
        await source.OpenDevTools();
      } catch (err) {
        logger.warn('[WailsBackendGateway] OpenDevTools failed:', err);
      }
      return;
    }
  }
}

async function closeSimulationWindow(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.CloseSimulationWindow === 'function') {
    try {
      return await ctx.app.CloseSimulationWindow();
    } catch {
      // Fallback
    }
  }
  return false;
}

async function openSidebarWindow(
  ctx: WailsGatewayContext,
  side: 'left' | 'right'
): Promise<boolean> {
  if (typeof ctx.app?.OpenSidebarWindow === 'function') {
    try {
      const res = await ctx.app.OpenSidebarWindow(side);
      if (res) return true;
    } catch {
      // Fallback for browser popup
    }
  }
  const width = side === 'left' ? 360 : 420;
  const height = 720;
  const screenW = globalThis.screen?.width || 1920;
  const screenH = globalThis.screen?.height || 1080;
  const left = side === 'left' ? 50 : Math.max(0, screenW - width - 50);
  const top = Math.round((screenH - height) / 2);

  try {
    const win = globalThis.open?.(
      `${globalThis.location.origin}${globalThis.location.pathname}?mode=sidebar-${side}`,
      `sidebar-${side}`,
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    return Boolean(win);
  } catch {
    return false;
  }
}

async function closeSidebarWindow(
  ctx: WailsGatewayContext,
  side: 'left' | 'right'
): Promise<boolean> {
  if (typeof ctx.app?.CloseSidebarWindow === 'function') {
    try {
      return await ctx.app.CloseSidebarWindow(side);
    } catch {
      // Fallback
    }
  }
  return false;
}

/**
 * Opens the detached terminal as a native Wails window, falling back to a browser popup.
 */
async function openTerminalWindow(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.OpenTerminalWindow === 'function') {
    try {
      const opened = await ctx.app.OpenTerminalWindow();
      if (opened) return true;
    } catch {
      // Fall back to the browser popup below.
    }
  }

  const width = 900;
  const height = 560;
  const screenW = globalThis.screen?.width || 1920;
  const screenH = globalThis.screen?.height || 1080;
  const left = Math.max(0, Math.round((screenW - width) / 2));
  const top = Math.max(0, Math.round((screenH - height) / 2));

  try {
    const url = `${globalThis.location.origin}${globalThis.location.pathname}?mode=terminal`;
    const win = globalThis.open?.(
      url,
      'terminal',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=no`
    );
    return Boolean(win);
  } catch {
    return false;
  }
}

/**
 * Closes the detached terminal window when the native binding is available.
 */
async function closeTerminalWindow(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.CloseTerminalWindow === 'function') {
    try {
      return await ctx.app.CloseTerminalWindow();
    } catch {
      // No browser-side window handle to close.
    }
  }
  return false;
}

/**
 * Opens the detached Traffic Profile modal window as a native Wails window,
 * falling back to a browser popup when the binding is unavailable.
 */
async function openTrafficProfileWindow(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.OpenTrafficProfileWindow === 'function') {
    try {
      const res = await ctx.app.OpenTrafficProfileWindow();
      if (res) return true;
    } catch {
      // Fallback for browser popup
    }
  }
  const width = 980;
  const screenW = globalThis.screen?.width || 1920;
  const screenH = globalThis.screen?.height || 1080;
  const height = Math.max(1, Math.round(screenH / 2));
  const left = Math.max(0, Math.round((screenW - width) / 2));
  const top = Math.max(0, Math.round((screenH - height) / 2));

  try {
    const url = `${globalThis.location.origin}${globalThis.location.pathname}?mode=traffic-profile`;
    const win = globalThis.open?.(
      url,
      'traffic-profile',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    return Boolean(win);
  } catch {
    return false;
  }
}

/**
 * Closes the detached Traffic Profile window when the native binding is available.
 */
async function closeTrafficProfileWindow(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.CloseTrafficProfileWindow === 'function') {
    try {
      return await ctx.app.CloseTrafficProfileWindow();
    } catch {
      // No browser-side window handle to close.
    }
  }
  return false;
}

export const wailsChildWindowOps = {
  openSimulationWindow,
  openDevTools,
  closeSimulationWindow,
  openSidebarWindow,
  closeSidebarWindow,
  openTerminalWindow,
  closeTerminalWindow,
  openTrafficProfileWindow,
  closeTrafficProfileWindow,
};

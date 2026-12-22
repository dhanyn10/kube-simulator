import type { WailsGatewayContext } from './wailsGatewayContext';
import {
  appBindings,
  getRuntimeWindow,
  isMockFunction,
  isWailsDesktop,
} from './wailsGatewayTarget';

async function minimizeWindow(ctx: WailsGatewayContext): Promise<void> {
  if (isMockFunction(ctx.app?.MinimizeWindow)) {
    await ctx.app.MinimizeWindow();
    return;
  }
  if (isWailsDesktop()) {
    const runtimeWin = getRuntimeWindow();
    if (typeof runtimeWin?.Minimise === 'function') {
      try {
        await runtimeWin.Minimise();
        return;
      } catch {
        // Fallback to bindings
      }
    }
    if (typeof appBindings?.MinimizeWindow === 'function') {
      try {
        await appBindings.MinimizeWindow();
        return;
      } catch {
        // Fallback to this.app
      }
    }
  }
  if (typeof ctx.app?.MinimizeWindow === 'function') {
    try {
      await ctx.app.MinimizeWindow();
    } catch {
      // Graceful fallback for pure browser or test environment
    }
  }
}

async function maximizeWindow(ctx: WailsGatewayContext): Promise<void> {
  if (isMockFunction(ctx.app?.MaximizeWindow)) {
    await ctx.app.MaximizeWindow();
    return;
  }
  if (isWailsDesktop()) {
    const runtimeWin = getRuntimeWindow();
    if (typeof runtimeWin?.ToggleMaximise === 'function') {
      try {
        await runtimeWin.ToggleMaximise();
        return;
      } catch {
        // Fallback to bindings
      }
    }
    if (typeof appBindings?.MaximizeWindow === 'function') {
      try {
        await appBindings.MaximizeWindow();
        return;
      } catch {
        // Fallback to this.app
      }
    }
  }
  if (typeof ctx.app?.MaximizeWindow === 'function') {
    try {
      await ctx.app.MaximizeWindow();
    } catch {
      // Graceful fallback for pure browser or test environment
    }
  }
}

async function closeWindow(ctx: WailsGatewayContext): Promise<void> {
  if (isMockFunction(ctx.app?.CloseWindow)) {
    await ctx.app.CloseWindow();
    return;
  }
  if (isWailsDesktop()) {
    const runtimeWin = getRuntimeWindow();
    if (typeof runtimeWin?.Close === 'function') {
      try {
        await runtimeWin.Close();
        return;
      } catch {
        // Fallback to bindings
      }
    }
    if (typeof appBindings?.CloseWindow === 'function') {
      try {
        await appBindings.CloseWindow();
        return;
      } catch {
        // Fallback to this.app
      }
    }
  }
  if (typeof ctx.app?.CloseWindow === 'function') {
    try {
      await ctx.app.CloseWindow();
    } catch {
      // Graceful fallback for pure browser or test environment
    }
  }
}

function calculateAppHeight(ctx: WailsGatewayContext, screenHeight: number): Promise<number> {
  if (typeof ctx.app?.CalculateAppHeight === 'function') {
    return Promise.resolve(ctx.app.CalculateAppHeight(screenHeight));
  }
  return Promise.resolve(Math.round(screenHeight * 0.85));
}

function getTargetScreen(ctx: WailsGatewayContext, screens: any[]): Promise<any> {
  if (typeof ctx.app?.GetTargetScreen === 'function') {
    return Promise.resolve(ctx.app.GetTargetScreen(screens));
  }
  return Promise.resolve(false);
}

function getTargetScreenHeight(
  ctx: WailsGatewayContext,
  screens: any[]
): Promise<number | boolean> {
  if (typeof ctx.app?.GetTargetScreenHeight === 'function') {
    return Promise.resolve(ctx.app.GetTargetScreenHeight(screens));
  }
  return Promise.resolve(1080);
}

export const wailsWindowOps = {
  minimizeWindow,
  maximizeWindow,
  closeWindow,
  calculateAppHeight,
  getTargetScreen,
  getTargetScreenHeight,
};

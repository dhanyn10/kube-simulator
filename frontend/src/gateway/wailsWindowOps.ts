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

interface SavedWindowBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

let savedWindowBounds: SavedWindowBounds | null = null;

const readRuntimeBounds = async (runtimeWin: any): Promise<SavedWindowBounds | null> => {
  try {
    const position = await runtimeWin.Position();
    const size = await runtimeWin.Size();
    if (!position || !size) return null;
    return { x: position.x ?? position.X, y: position.y ?? position.Y, width: size.width ?? size.Width, height: size.height ?? size.Height };
  } catch {
    return null;
  }
};

const toggleRuntimeWindowBounds = async (runtimeWin: any): Promise<boolean> => {
  if (
    typeof runtimeWin?.GetScreen !== 'function' ||
    typeof runtimeWin?.SetPosition !== 'function' ||
    typeof runtimeWin?.SetSize !== 'function'
  ) {
    return false;
  }

  try {
    if (!savedWindowBounds) {
      const bounds = await readRuntimeBounds(runtimeWin);
      const screen = await runtimeWin.GetScreen();
      const workArea = screen?.WorkArea;
      const height = workArea?.Height ?? workArea?.height ?? screen?.Size?.Height ?? screen?.Size?.height;
      if (!bounds || !height) return false;

      // Expand height only to the usable screen height, keeping the window's
      // current horizontal position and width.
      savedWindowBounds = bounds;
      const targetY = workArea?.Y ?? workArea?.y ?? screen?.Y ?? 0;
      await runtimeWin.SetPosition(bounds.x, targetY);
      await runtimeWin.SetSize(bounds.width, height);
      return true;
    }

    const bounds = savedWindowBounds;
    savedWindowBounds = null;
    await runtimeWin.SetPosition(bounds.x, bounds.y);
    await runtimeWin.SetSize(bounds.width, bounds.height);
    return true;
  } catch {
    return false;
  }
};

type AsyncAction = () => Promise<unknown>;

const runAsyncAction = async (action: AsyncAction | undefined): Promise<boolean> => {
  if (!action) return false;
  try {
    await action();
    return true;
  } catch {
    return false;
  }
};

const maximizeRuntimeWindow = async (runtimeWin: any): Promise<boolean> => {
  if (await toggleRuntimeWindowBounds(runtimeWin)) return true;
  const toggleAction =
    typeof runtimeWin?.ToggleMaximise === 'function'
      ? () => runtimeWin.ToggleMaximise()
      : undefined;
  if (await runAsyncAction(toggleAction)) return true;
  const bindingAction =
    typeof appBindings?.MaximizeWindow === 'function'
      ? () => appBindings.MaximizeWindow()
      : undefined;
  return runAsyncAction(bindingAction);
};

async function maximizeWindow(ctx: WailsGatewayContext): Promise<void> {
  if (isMockFunction(ctx.app?.MaximizeWindow)) {
    await ctx.app.MaximizeWindow();
    return;
  }
  if (isWailsDesktop() && await maximizeRuntimeWindow(getRuntimeWindow())) {
    return;
  }
  const fallbackAction =
    typeof ctx.app?.MaximizeWindow === 'function'
      ? () => ctx.app.MaximizeWindow()
      : undefined;
  await runAsyncAction(fallbackAction);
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
  return Promise.resolve(Math.round(screenHeight * 0.8));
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

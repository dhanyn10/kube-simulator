import * as wailsApp from '@wailsjs/go/main/App.js';
import * as wailsRuntime from '@wailsjs/runtime';
import { Window } from '@wailsio/runtime';
import * as appBindings from '@bindings/build-wails/backend/app/app';
import { isWailsDesktop } from './mocks';

export function isMockFunction(fn: any): boolean {
  return typeof fn === 'function' && (Boolean(fn._isMockFunction) || Boolean(fn.mock));
}

function getWailsFallback(wailsModule: any, prop: string | symbol): any {
  try {
    const fallback = wailsModule?.[prop];
    if (isMockFunction(fallback)) {
      return fallback;
    }
  } catch {
    // Vitest throws when accessing an unmocked export on a vi.mock'd module
  }
  return undefined;
}

export function resolveWailsTarget(
  primary: any,
  secondary: any,
  bindings: any,
  wailsModule: any
) {
  const root = primary || secondary || bindings || {};
  return new Proxy(root, {
    get(_target, prop) {
      if (primary && prop in primary && primary[prop] !== undefined) return primary[prop];
      if (secondary && prop in secondary && secondary[prop] !== undefined) return secondary[prop];
      if (bindings && prop in bindings && bindings[prop] !== undefined) return bindings[prop];
      return getWailsFallback(wailsModule, prop);
    },
  });
}

export function resolveWailsAppTarget(directApp: any, windowApp: any): any {
  const bindings = isWailsDesktop() ? appBindings : undefined;
  return resolveWailsTarget(directApp, windowApp, bindings, wailsApp);
}

export function resolveWailsRuntimeTarget(directRuntime: any, windowRuntime: any): any {
  return resolveWailsTarget(directRuntime, windowRuntime, undefined, wailsRuntime);
}

export function getRuntimeWindow(): any {
  const g = globalThis as any;
  if (g.wails?.Window) return g.wails.Window;
  if (g.window?.wails?.Window) return g.window.wails.Window;
  return Window;
}

export { wailsApp, wailsRuntime, appBindings, Window, isWailsDesktop };

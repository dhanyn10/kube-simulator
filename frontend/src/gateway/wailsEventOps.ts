import type { WailsGatewayContext } from './wailsGatewayContext';

function onEvent(
  ctx: WailsGatewayContext,
  eventName: string,
  callback: (...args: any[]) => void
): () => void {
  if (typeof ctx.runtime?.EventsOn === 'function') {
    const unsub = ctx.runtime.EventsOn(eventName, callback);
    return typeof unsub === 'function' ? unsub : () => {};
  }
  return () => {};
}

function emitEvent(ctx: WailsGatewayContext, eventName: string, ...args: any[]): void {
  if (typeof ctx.runtime?.EventsEmit === 'function') {
    ctx.runtime.EventsEmit(eventName, ...args);
  }
}

export const wailsEventOps = { onEvent, emitEvent };

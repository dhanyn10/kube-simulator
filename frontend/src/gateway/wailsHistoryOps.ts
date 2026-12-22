import { HistoryItem } from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';

function getHistoryLogs(ctx: WailsGatewayContext): Promise<HistoryItem[]> {
  if (typeof ctx.app?.GetHistoryLogs === 'function') {
    return Promise.resolve(ctx.app.GetHistoryLogs());
  }
  return Promise.resolve([]);
}

function getCurrentHistoryIndex(ctx: WailsGatewayContext): Promise<number> {
  if (typeof ctx.app?.GetCurrentHistoryIndex === 'function') {
    return Promise.resolve(ctx.app.GetCurrentHistoryIndex());
  }
  return Promise.resolve(0);
}

async function pushHistory(ctx: WailsGatewayContext, stateJson: string): Promise<void> {
  if (typeof ctx.app?.PushHistory === 'function') {
    await ctx.app.PushHistory(stateJson);
  }
}

function jumpToHistory(ctx: WailsGatewayContext, index: number): Promise<string> {
  if (typeof ctx.app?.JumpToHistory === 'function') {
    return Promise.resolve(ctx.app.JumpToHistory(index));
  }
  return Promise.resolve('');
}

function undo(ctx: WailsGatewayContext): Promise<string | null> {
  if (typeof ctx.app?.Undo === 'function') {
    return Promise.resolve(ctx.app.Undo());
  }
  return Promise.resolve(null);
}

function redo(ctx: WailsGatewayContext): Promise<string | null> {
  if (typeof ctx.app?.Redo === 'function') {
    return Promise.resolve(ctx.app.Redo());
  }
  return Promise.resolve(null);
}

export const wailsHistoryOps = {
  getHistoryLogs,
  getCurrentHistoryIndex,
  pushHistory,
  jumpToHistory,
  undo,
  redo,
};

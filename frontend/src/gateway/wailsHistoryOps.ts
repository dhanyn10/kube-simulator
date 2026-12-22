import { HistoryItem } from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';

async function getHistoryLogs(ctx: WailsGatewayContext): Promise<HistoryItem[]> {
  if (typeof ctx.app?.GetHistoryLogs === 'function') {
    return ctx.app.GetHistoryLogs();
  }
  return [];
}

async function getCurrentHistoryIndex(ctx: WailsGatewayContext): Promise<number> {
  if (typeof ctx.app?.GetCurrentHistoryIndex === 'function') {
    return ctx.app.GetCurrentHistoryIndex();
  }
  return 0;
}

async function pushHistory(ctx: WailsGatewayContext, stateJson: string): Promise<void> {
  if (typeof ctx.app?.PushHistory === 'function') {
    await ctx.app.PushHistory(stateJson);
  }
}

async function jumpToHistory(ctx: WailsGatewayContext, index: number): Promise<string> {
  if (typeof ctx.app?.JumpToHistory === 'function') {
    return ctx.app.JumpToHistory(index);
  }
  return '';
}

async function undo(ctx: WailsGatewayContext): Promise<string | null> {
  if (typeof ctx.app?.Undo === 'function') {
    return ctx.app.Undo();
  }
  return null;
}

async function redo(ctx: WailsGatewayContext): Promise<string | null> {
  if (typeof ctx.app?.Redo === 'function') {
    return ctx.app.Redo();
  }
  return null;
}

export const wailsHistoryOps = {
  getHistoryLogs,
  getCurrentHistoryIndex,
  pushHistory,
  jumpToHistory,
  undo,
  redo,
};

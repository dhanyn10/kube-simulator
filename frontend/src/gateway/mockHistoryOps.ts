import { HistoryItem } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';

async function getHistoryLogs(ctx: MockGatewayContext): Promise<HistoryItem[]> {
  return [...ctx.historyLogs];
}

async function getCurrentHistoryIndex(ctx: MockGatewayContext): Promise<number> {
  return ctx.currentHistoryIndex;
}

async function pushHistory(ctx: MockGatewayContext, stateJson: string): Promise<void> {
  let actionName = 'Action';
  let timestamp = Date.now();
  try {
    const parsed = JSON.parse(stateJson);
    if (parsed.actionName) actionName = parsed.actionName;
    if (parsed.timestamp) timestamp = parsed.timestamp;
  } catch {
    // ignore
  }

  const nextIndex = ctx.historySnapshots.length;
  ctx.historySnapshots.push(stateJson);
  ctx.historyLogs.push({ index: nextIndex, actionName, timestamp });
  ctx.currentHistoryIndex = nextIndex;
}

async function jumpToHistory(ctx: MockGatewayContext, index: number): Promise<string> {
  if (index >= 0 && index < ctx.historySnapshots.length) {
    ctx.currentHistoryIndex = index;
    return ctx.historySnapshots[index];
  }
  return '';
}

async function undo(ctx: MockGatewayContext): Promise<string | null> {
  if (ctx.currentHistoryIndex > 0) {
    ctx.currentHistoryIndex -= 1;
    return ctx.historySnapshots[ctx.currentHistoryIndex];
  }
  return null;
}

async function redo(ctx: MockGatewayContext): Promise<string | null> {
  if (ctx.currentHistoryIndex < ctx.historySnapshots.length - 1) {
    ctx.currentHistoryIndex += 1;
    return ctx.historySnapshots[ctx.currentHistoryIndex];
  }
  return null;
}

export const mockHistoryOps = {
  getHistoryLogs,
  getCurrentHistoryIndex,
  pushHistory,
  jumpToHistory,
  undo,
  redo,
};

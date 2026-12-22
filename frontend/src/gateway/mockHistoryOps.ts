import { HistoryItem } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';

function getHistoryLogs(ctx: MockGatewayContext): Promise<HistoryItem[]> {
  return Promise.resolve([...ctx.historyLogs]);
}

function getCurrentHistoryIndex(ctx: MockGatewayContext): Promise<number> {
  return Promise.resolve(ctx.currentHistoryIndex);
}

function pushHistory(ctx: MockGatewayContext, stateJson: string): Promise<void> {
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
  return Promise.resolve();
}

function jumpToHistory(ctx: MockGatewayContext, index: number): Promise<string> {
  if (index >= 0 && index < ctx.historySnapshots.length) {
    ctx.currentHistoryIndex = index;
    return Promise.resolve(ctx.historySnapshots[index]);
  }
  return Promise.resolve('');
}

function undo(ctx: MockGatewayContext): Promise<string | null> {
  if (ctx.currentHistoryIndex > 0) {
    ctx.currentHistoryIndex -= 1;
    return Promise.resolve(ctx.historySnapshots[ctx.currentHistoryIndex]);
  }
  return Promise.resolve(null);
}

function redo(ctx: MockGatewayContext): Promise<string | null> {
  if (ctx.currentHistoryIndex < ctx.historySnapshots.length - 1) {
    ctx.currentHistoryIndex += 1;
    return Promise.resolve(ctx.historySnapshots[ctx.currentHistoryIndex]);
  }
  return Promise.resolve(null);
}

export const mockHistoryOps = {
  getHistoryLogs,
  getCurrentHistoryIndex,
  pushHistory,
  jumpToHistory,
  undo,
  redo,
};

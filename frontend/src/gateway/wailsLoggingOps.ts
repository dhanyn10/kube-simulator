import { LogStorageInfo, LogFields } from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';

function writeLog(
  ctx: WailsGatewayContext,
  category: string,
  level: string,
  message: string
): Promise<boolean> {
  if (typeof ctx.app?.WriteLog === 'function') {
    return Promise.resolve(ctx.app.WriteLog(category, level, message));
  }
  return Promise.resolve(true);
}

function writeLogFields(
  ctx: WailsGatewayContext,
  category: string,
  level: string,
  message: string,
  fields: LogFields
): Promise<boolean> {
  if (typeof ctx.app?.WriteLogFields === 'function') {
    return Promise.resolve(ctx.app.WriteLogFields(
      category, level, message,
      fields.id ?? '', fields.actor ?? '', fields.resourceId ?? '', fields.status ?? '',
    ));
  }
  // Fall back to the legacy three-argument write so a stale binding still logs.
  return Promise.resolve(ctx.writeLog(category, level, message));
}

function openLogFile(ctx: WailsGatewayContext, filePath?: string): Promise<boolean> {
  if (typeof ctx.app?.OpenLogFile === 'function') {
    return Promise.resolve(ctx.app.OpenLogFile(filePath));
  }
  return Promise.resolve(false);
}

async function getLogStorageInfo(ctx: WailsGatewayContext): Promise<LogStorageInfo> {
  if (typeof ctx.app?.GetLogStorageInfo === 'function') {
    const info = await ctx.app.GetLogStorageInfo();
    if (info) return info;
  }
  return { retainedBytes: 0, maxTotalBytes: 0, ceilingBytes: 0, retentionDays: 0, logDirectory: '' };
}

function setLogRetentionDays(ctx: WailsGatewayContext, days: number): Promise<boolean> {
  if (typeof ctx.app?.SetLogRetentionDays === 'function') {
    return Promise.resolve(ctx.app.SetLogRetentionDays(days));
  }
  return Promise.resolve(true);
}

function setLogMaxTotalBytes(ctx: WailsGatewayContext, bytes: number): Promise<boolean> {
  if (typeof ctx.app?.SetLogMaxTotalBytes === 'function') {
    return Promise.resolve(ctx.app.SetLogMaxTotalBytes(bytes));
  }
  return Promise.resolve(true);
}

function purgeAllLogs(ctx: WailsGatewayContext): Promise<number> {
  if (typeof ctx.app?.PurgeAllLogs === 'function') {
    return Promise.resolve(ctx.app.PurgeAllLogs());
  }
  return Promise.resolve(0);
}

export const wailsLoggingOps = {
  writeLog,
  writeLogFields,
  openLogFile,
  getLogStorageInfo,
  setLogRetentionDays,
  setLogMaxTotalBytes,
  purgeAllLogs,
};

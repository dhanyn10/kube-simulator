import { LogStorageInfo, LogFields } from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';

async function writeLog(
  ctx: WailsGatewayContext,
  category: string,
  level: string,
  message: string
): Promise<boolean> {
  if (typeof ctx.app?.WriteLog === 'function') {
    return ctx.app.WriteLog(category, level, message);
  }
  return true;
}

async function writeLogFields(
  ctx: WailsGatewayContext,
  category: string,
  level: string,
  message: string,
  fields: LogFields
): Promise<boolean> {
  if (typeof ctx.app?.WriteLogFields === 'function') {
    return ctx.app.WriteLogFields(
      category, level, message,
      fields.id ?? '', fields.actor ?? '', fields.resourceId ?? '', fields.status ?? '',
    );
  }
  // Fall back to the legacy three-argument write so a stale binding still logs.
  return ctx.writeLog(category, level, message);
}

async function openLogFile(ctx: WailsGatewayContext, filePath?: string): Promise<boolean> {
  if (typeof ctx.app?.OpenLogFile === 'function') {
    return ctx.app.OpenLogFile(filePath);
  }
  return false;
}

async function getLogStorageInfo(ctx: WailsGatewayContext): Promise<LogStorageInfo> {
  if (typeof ctx.app?.GetLogStorageInfo === 'function') {
    const info = await ctx.app.GetLogStorageInfo();
    if (info) return info;
  }
  return { retainedBytes: 0, maxTotalBytes: 0, ceilingBytes: 0, retentionDays: 0, logDirectory: '' };
}

async function setLogRetentionDays(ctx: WailsGatewayContext, days: number): Promise<boolean> {
  if (typeof ctx.app?.SetLogRetentionDays === 'function') {
    return ctx.app.SetLogRetentionDays(days);
  }
  return true;
}

async function setLogMaxTotalBytes(ctx: WailsGatewayContext, bytes: number): Promise<boolean> {
  if (typeof ctx.app?.SetLogMaxTotalBytes === 'function') {
    return ctx.app.SetLogMaxTotalBytes(bytes);
  }
  return true;
}

async function purgeAllLogs(ctx: WailsGatewayContext): Promise<number> {
  if (typeof ctx.app?.PurgeAllLogs === 'function') {
    return ctx.app.PurgeAllLogs();
  }
  return 0;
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

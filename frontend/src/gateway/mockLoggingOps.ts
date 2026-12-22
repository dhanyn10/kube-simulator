import { LogStorageInfo, LogFields } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';

/** Default ceiling (1 GiB) mirrored from the backend for mock log storage info. */
const LogMockCeiling = 1024 * 1024 * 1024;

async function writeLog(
  ctx: MockGatewayContext,
  category: string,
  level: string,
  message: string
): Promise<boolean> {
  ctx.loggedMessages.push({ category, level, message });
  return true;
}

async function writeLogFields(
  ctx: MockGatewayContext,
  category: string,
  level: string,
  message: string,
  fields: LogFields
): Promise<boolean> {
  ctx.loggedMessages.push({ category, level, message, fields });
  return true;
}

async function openLogFile(_ctx: MockGatewayContext, _filePath?: string): Promise<boolean> {
  return true;
}

async function getLogStorageInfo(_ctx: MockGatewayContext): Promise<LogStorageInfo> {
  return {
    retainedBytes: 0,
    maxTotalBytes: LogMockCeiling,
    ceilingBytes: LogMockCeiling,
    retentionDays: 14,
    logDirectory: '~/mock/kube-simulator',
  };
}

async function setLogRetentionDays(_ctx: MockGatewayContext, _days: number): Promise<boolean> {
  return true;
}

async function setLogMaxTotalBytes(_ctx: MockGatewayContext, _bytes: number): Promise<boolean> {
  return true;
}

async function purgeAllLogs(_ctx: MockGatewayContext): Promise<number> {
  return 0;
}

export const mockLoggingOps = {
  writeLog,
  writeLogFields,
  openLogFile,
  getLogStorageInfo,
  setLogRetentionDays,
  setLogMaxTotalBytes,
  purgeAllLogs,
};

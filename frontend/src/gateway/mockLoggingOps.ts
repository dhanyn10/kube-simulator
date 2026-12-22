import { LogStorageInfo, LogFields } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';

/** Default ceiling (1 GiB) mirrored from the backend for mock log storage info. */
const LogMockCeiling = 1024 * 1024 * 1024;

function writeLog(
  ctx: MockGatewayContext,
  category: string,
  level: string,
  message: string
): Promise<boolean> {
  ctx.loggedMessages.push({ category, level, message });
  return Promise.resolve(true);
}

function writeLogFields(
  ctx: MockGatewayContext,
  category: string,
  level: string,
  message: string,
  fields: LogFields
): Promise<boolean> {
  ctx.loggedMessages.push({ category, level, message, fields });
  return Promise.resolve(true);
}

function openLogFile(_ctx: MockGatewayContext, _filePath?: string): Promise<boolean> {
  return Promise.resolve(true);
}

function getLogStorageInfo(_ctx: MockGatewayContext): Promise<LogStorageInfo> {
  return Promise.resolve({
    retainedBytes: 0,
    maxTotalBytes: LogMockCeiling,
    ceilingBytes: LogMockCeiling,
    retentionDays: 14,
    logDirectory: '~/mock/kube-simulator',
  });
}

function setLogRetentionDays(_ctx: MockGatewayContext, _days: number): Promise<boolean> {
  return Promise.resolve(true);
}

function setLogMaxTotalBytes(_ctx: MockGatewayContext, _bytes: number): Promise<boolean> {
  return Promise.resolve(true);
}

function purgeAllLogs(_ctx: MockGatewayContext): Promise<number> {
  return Promise.resolve(0);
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

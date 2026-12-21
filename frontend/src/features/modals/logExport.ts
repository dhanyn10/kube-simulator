import { LogEntry } from '@/store/types';
import { getBackendGateway } from '@/gateway';
import { logger } from '@/features/logging/logger';

/**
 * Formats timestamp to ISO-like local date time string: YYYY-MM-DD HH:mm:ss
 */
export const formatFullDateTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const pad = (num: number) => String(num).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

/**
 * Converts log entries into formatted text for .log file export.
 */
export const formatLogsText = (logs: LogEntry[]): string => {
  return logs
    .map((log) => {
      const dateTime = formatFullDateTime(log.timestamp);
      const level = (log.level || 'info').toUpperCase().padEnd(5, ' ');
      const scope = log.scope ? `[${log.scope}]` : '[System]';
      return `[${dateTime}] [${level}] ${scope} ${log.message}`;
    })
    .join('\n');
};

/**
 * Opens the log JSON file directory in OS file explorer via Wails backend (App.OpenLogFile),
 * or falls back to browser JSON download if outside Wails context.
 */
export const exportLogsToFile = async (logs: LogEntry[]): Promise<boolean> => {
  try {
    const success = await getBackendGateway().openLogFile();
    if (success) return true;
    logger.warn('[LogExport] Backend OpenLogFile returned false, falling back to browser download.');
  } catch (error) {
    logger.error('[LogExport] Failed to open log directory via backend:', error);
  }

  if (logs.length === 0) return false;

  const jsonlContent = logs.map((log) => JSON.stringify(log)).join('\n');
  const blob = new Blob([jsonlContent], { type: 'application/x-ndjson;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timeStr = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const filename = `app_logs_${dateStr}_${timeStr}.jsonl`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
};

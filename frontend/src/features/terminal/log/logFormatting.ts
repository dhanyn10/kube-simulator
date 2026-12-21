import { cleanProjectName, sanitizeSlug } from '@/lib/utils';
import type { CommandHistoryEntry } from '@/types';

/**
 * Formats a Date instance into a standardized CLI command timestamp string (YYYY-MM-DD HH:mm:ss).
 *
 * @param d - Date instance to format (defaults to current Date).
 * @returns Formatted timestamp string.
 */
export const formatCommandTimestamp = (d = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  const seconds = pad(d.getSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

/** Maps history entries to arrow-key commands, collapsing consecutive duplicates. */
export const toHistoryCommands = (entries: CommandHistoryEntry[]): string[] => {
  const commands: string[] = [];
  for (const entry of entries) {
    if (commands.at(-1) !== entry.command) commands.push(entry.command);
  }
  return commands;
};

/**
 * Creates a repeated character divider line for log formatting.
 *
 * @param char - Character to repeat (defaults to '-').
 * @param length - Total length of the divider line (defaults to 50).
 * @returns Formatted divider string.
 */
export const makeDivider = (char = '-', length = 50): string => char.repeat(length);

/**
 * Generates a standardized log file download name formatted with project name, active tab, and timestamp.
 *
 * @param projectName - Optional active project name.
 * @param activeTab - Active terminal tab ('activity' or 'logs').
 * @param resourceName - Optional target resource name for container log exports.
 * @returns Sanitized log filename string.
 */
export const generateLogFilename = (
  projectName?: string | null,
  activeTab?: 'activity' | 'logs',
  resourceName?: string
): string => {
  let prefix = activeTab === 'activity' ? 'activity-history' : 'resource-logs';
  if (projectName) {
    const cleanProject = cleanProjectName(projectName);
    if (cleanProject) {
      prefix = `${prefix}-${cleanProject}`;
    }
  }
  if (activeTab === 'logs' && resourceName) {
    const cleanResource = sanitizeSlug(String(resourceName).toLowerCase());
    if (cleanResource) {
      prefix = `${prefix}-${cleanResource}`;
    }
  }

  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10);
  const timeStr = date.toTimeString().slice(0, 8).replaceAll(':', '-');
  return `${prefix}_${dateStr}_${timeStr}.log`;
};

/**
 * Triggers a client-side browser file download containing log text lines.
 *
 * @param logs - Array of log message strings.
 * @param filename - Target download filename.
 */
export const exportLogFile = (logs: string[], filename: string) => {
  if (!logs || logs.length === 0) return;
  const content = logs.join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

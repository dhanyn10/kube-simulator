import React from 'react';
import type { CommandHistoryEntry } from '@/types';
import { escapeRegExpMeta } from '@/lib/utils';

/** Category classification for terminal log line styling. */
type LogCategory = 'header' | 'success' | 'error' | 'warn' | 'cmd' | 'divider' | 'resource' | 'default';

/**
 * Checks if a log line represents CLI table column headers (e.g. NAME, STATUS, READY, etc.).
 *
 * @param line - Raw log line string.
 * @returns True if the line is a table column header line.
 */
const isHeaderLine = (line: string): boolean => {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('---') || trimmed.startsWith('===')) return false;

  const upper = trimmed.toUpperCase();

  const hasNameHeader = upper.includes('NAME') && (
    upper.includes('READY') ||
    upper.includes('STATUS') ||
    upper.includes('TYPE') ||
    upper.includes('DATA') ||
    upper.includes('CLUSTER') ||
    upper.includes('ROLE') ||
    upper.includes('ATTACHED') ||
    upper.includes('CLASS') ||
    upper.includes('REFERENCE') ||
    upper.includes('HOSTS')
  );

  const hasCurrentHeader = upper.startsWith('CURRENT') && upper.includes('NAME');
  const hasEventHeader = upper.includes('TYPE') && upper.includes('REASON') && upper.includes('AGE');

  return hasNameHeader || hasCurrentHeader || hasEventHeader;
};

/**
 * Determines the category classification of a log line string for color mapping.
 *
 * @param line - Raw log line string.
 * @returns Category key for color styling.
 */
const getLogCategory = (line: string): LogCategory => {
  if (isHeaderLine(line)) return 'header';

  // Check for error / failed execution (Red)
  if (
    line.includes('[ERROR]') ||
    line.includes('[FATAL]') ||
    line.includes('Error from server') ||
    line.includes('error:') ||
    line.includes('command not found') ||
    line.includes('Access Denied') ||
    line.includes('Failed') ||
    line.includes('ErrImagePull') ||
    line.includes('ImagePullBackOff') ||
    line.includes('CrashLoopBackOff') ||
    line.includes('OOMKilled') ||
    line.includes('NotFound') ||
    line.includes('Forbidden') ||
    line.includes('-> Error') ||
    line.includes('-> Failed')
  ) {
    return 'error';
  }

  // Check for positive status transitions & successful execution (Green) FIRST to avoid 'Pending' substring collisions
  if (
    line.includes('[SUCCESS]') ||
    line.includes('Pending -> Running') ||
    line.includes('pending -> ready') ||
    line.includes('1/1') ||
    line.includes('Container ready') ||
    line.includes('Started container') ||
    line.includes('Successfully') ||
    line.includes('Switched to context') ||
    line.includes('created') ||
    line.includes('applied') ||
    line.includes('Secret Mode Unlocked') ||
    line.includes('Unlocked!') ||
    line.includes('Verified') ||
    (line.includes('READY') && !isHeaderLine(line))
  ) {
    return 'success';
  }

  // Check for negative transitions & warnings (Orange)
  if (
    line.includes('[WARN]') ||
    line.includes('[WARNING]') ||
    line.includes('warning:') ||
    line.includes('Pending') ||
    line.includes('Waiting') ||
    line.includes('Terminated') ||
    line.includes('Terminating') ||
    line.includes('Scaling down') ||
    line.includes('Stopping') ||
    line.includes('Running -> Pending') ||
    line.includes('ready -> pending') ||
    line.includes('0/1')
  ) {
    return 'warn';
  }

  if (line.includes('Running')) {
    return 'success';
  }

  if (line.startsWith('$') || line.startsWith('>')) return 'cmd';
  if (line.includes('===') || line.includes('---')) return 'divider';
  if (line.includes('POD:') || line.includes('DEPLOYMENT:') || line.includes('SERVICE:')) return 'resource';

  return 'default';
};

/** Outcome derived for a single `$ command` line in the activity log. */
export type TerminalCommandStatus = 'success' | 'failure';

/** Marker describing the derived outcome of one command line. */
export interface TerminalCommandMarker {
  /** Zero-based index of the command line in the activity log. */
  lineIndex: number;
  /** Derived outcome based on the output lines following the command. */
  status: TerminalCommandStatus;
}

/** Returns true when a log line represents a user-entered command. */
const isCommandLogLine = (line: string): boolean => line.startsWith('$ ');

/**
 * Detects a failure from the output lines produced by a single command.
 * The echoed `$ command` line itself is excluded so command text containing
 * words like "Failed" cannot mark its own execution as failed.
 */
export const detectCommandStatus = (outputLines: string[]): TerminalCommandStatus =>
  outputLines.some((line) => !isCommandLogLine(line) && !line.startsWith('> ') && getLogCategory(line) === 'error')
    ? 'failure'
    : 'success';

/** Collects recorded statuses per command so repeated commands keep their order. */
const collectStatusesByCommand = (entries: CommandHistoryEntry[]): Map<string, TerminalCommandStatus[]> => {
  const statuses = new Map<string, TerminalCommandStatus[]>();
  for (const entry of entries) {
    if (!entry.status || !entry.command) continue;
    const queued = statuses.get(entry.command) ?? [];
    queued.push(entry.status);
    statuses.set(entry.command, queued);
  }
  return statuses;
};

/**
 * Derives success/failure markers for command lines in the activity log.
 * Recorded statuses are preferred; lines without one fall back to the legacy
 * heuristic of classifying any following error line as a failure.
 *
 * @param lines - Ordered activity log lines.
 * @param entries - Command history entries with recorded execution outcomes.
 * @returns One marker per command line.
 */
export const deriveCommandMarkers = (
  lines: string[],
  entries: CommandHistoryEntry[] = []
): TerminalCommandMarker[] => {
  const markers: TerminalCommandMarker[] = [];
  const statusesByCommand = collectStatusesByCommand(entries);
  let current: { marker: TerminalCommandMarker; explicit: boolean } | undefined;

  lines.forEach((line, index) => {
    if (isCommandLogLine(line)) {
      const queued = statusesByCommand.get(line.slice(2));
      const status = queued?.shift() ?? 'success';
      current = { marker: { lineIndex: index, status }, explicit: queued !== undefined };
      markers.push(current.marker);
      return;
    }
    if (current && !current.explicit && current.marker.status === 'success' && getLogCategory(line) === 'error') {
      current.marker.status = 'failure';
    }
  });

  return markers;
};

const LOG_COLOR_MAP: Record<LogCategory, { dark: string; light: string }> = {
  header: { dark: 'text-white font-bold', light: 'text-slate-900 font-bold' },
  success: { dark: 'text-emerald-400 font-semibold', light: 'text-emerald-600 font-semibold' },
  error: { dark: 'text-rose-400 font-semibold', light: 'text-rose-600 font-semibold' },
  warn: { dark: 'text-amber-400 font-semibold', light: 'text-amber-600 font-semibold' },
  cmd: { dark: 'text-cyan-400 font-bold', light: 'text-cyan-600 font-bold' },
  divider: { dark: 'text-slate-500 font-bold', light: 'text-slate-400 font-bold' },
  resource: { dark: 'text-purple-400 font-semibold', light: 'text-purple-600 font-semibold' },
  default: { dark: 'text-slate-300', light: 'text-slate-700' },
};

/**
 * Returns Tailwind CSS color utility classes based on log line content and active theme mode.
 *
 * @param line - Log message string.
 * @param colorMode - Active color mode ('dark' or 'light').
 * @returns Tailwind CSS class string.
 */
export const getLogLineColorClass = (line: string, colorMode: 'dark' | 'light'): string => {
  const category = getLogCategory(line);
  const modeKey = colorMode === 'dark' ? 'dark' : 'light';
  return LOG_COLOR_MAP[category][modeKey];
};

/**
 * Compiles a case-insensitive literal search pattern once so every log row can
 * reuse it instead of rebuilding a RegExp on each render.
 *
 * @param searchQuery - Raw user search text.
 * @returns A global, case-insensitive RegExp, or null when the query is empty.
 */
export const compileLogHighlightPattern = (searchQuery: string): RegExp | null => {
  if (!searchQuery) return null;
  const escapedSearch = escapeRegExpMeta(searchQuery);
  return new RegExp(`(${escapedSearch})`, 'gi');
};

/**
 * Formats a log line content element, applying search term highlighting when a query is provided.
 *
 * @param line - Raw log message string.
 * @param colorMode - Active color mode ('dark' or 'light').
 * @param searchQuery - Search highlight string.
 * @param compiledPattern - Optional pattern precompiled by `compileLogHighlightPattern`.
 * @returns Renderable React node element with highlighted search matches.
 */
export const formatLogLineContent = (
  line: string,
  colorMode: 'dark' | 'light',
  searchQuery: string,
  compiledPattern?: RegExp | null
): React.ReactNode => {
  const textClass = getLogLineColorClass(line, colorMode);
  const pattern = compiledPattern === undefined ? compileLogHighlightPattern(searchQuery) : compiledPattern;

  if (!pattern) {
    return React.createElement('span', { className: textClass }, line);
  }

  const q = searchQuery.toLowerCase();
  const parts = line.split(pattern);
  const partsWithObjects = parts.map((part, index) => ({
    key: `highlight-part-${index}-${part}`,
    text: part,
    isMatch: part.toLowerCase() === q,
  }));

  return React.createElement(
    'span',
    { className: textClass },
    partsWithObjects.map((item) => {
      if (item.isMatch) {
        return React.createElement('mark', { key: item.key, className: 'bg-yellow-500 text-black px-0.5 rounded' }, item.text);
      }
      return item.text;
    })
  );
};

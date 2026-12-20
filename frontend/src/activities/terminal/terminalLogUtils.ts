import React from 'react';
import { Node } from '@xyflow/react';
import { cleanProjectName, sanitizeSlug } from '@/lib/utils';
import { K8sNodeData, type CommandHistoryEntry } from '@/types';

export type { CommandHistoryEntry } from '@/types';

const normalizeFilterTypes = (filterType?: string | string[]): string[] | null => {
  if (!filterType) return null;
  return Array.isArray(filterType) ? filterType : [filterType];
};

const toLowerCaseString = (value: unknown): string => {
  if (typeof value === 'string') return value.toLowerCase();
  if (typeof value === 'number') return String(value).toLowerCase();
  return '';
};

const matchesPodHash = (node: Node, normalized: string, podHash: string): boolean => {
  return node.type === 'Pod' && Boolean(podHash) && normalized.includes(`-${podHash}-`);
};

const matchesStackedStatefulSetPod = (node: Node, normalized: string, label: string): boolean => {
  if (node.type !== 'Pod') return false;
  const data = node.data as any;
  const isStatefulSet = data?.workloadType === 'StatefulSet' || data?.type === 'StatefulSet';
  const replicas = Number(data?.replicas);
  if (!isStatefulSet || !Number.isFinite(replicas) || replicas <= 1) return false;

  const baseName = String(data?.baseName || label.replace(/-\d+$/, '')).toLowerCase();
  const parsedStart = Number.parseInt(String(data?.replicaSuffix ?? '0'), 10);
  const start = Number.isFinite(parsedStart) ? parsedStart : 0;
  for (let offset = 0; offset < replicas; offset++) {
    if (normalized === `${baseName}-${start + offset}`) return true;
  }
  return false;
};

/**
 * Finds a canvas node matching either by ID, label, or pod group hash case-insensitively.
 * Supports finding stacked pod cards when targeted by specific replica pod names containing `podHash`.
 *
 * @param nodes - Array of React Flow canvas nodes.
 * @param targetName - Target node ID, label, or full pod name to locate.
 * @param filterType - Optional resource type string or array of allowed node types.
 * @returns Matching Node instance or undefined if not found.
 */
export const findNodeByTargetName = (
  nodes: Node[],
  targetName: string,
  filterType?: string | string[]
): Node<K8sNodeData> | undefined => {
  const normalized = targetName.toLowerCase();
  const types = normalizeFilterTypes(filterType);

  return nodes.find((node) => {
    if (types && !types.includes(node.type)) return false;
    const label = toLowerCaseString(node.data?.label);
    const podHash = toLowerCaseString(node.data?.podHash);
    if (node.id.toLowerCase() === normalized || label === normalized) return true;
    if (matchesPodHash(node, normalized, podHash)) return true;
    return matchesStackedStatefulSetPod(node, normalized, label);
  }) as Node<K8sNodeData> | undefined;
};

/**
 * Extracts attached child resources (e.g., secrets, configMaps, roles, HPAs) from canvas nodes.
 *
 * @template T - Type of the attached resource item.
 * @param nodes - Array of canvas nodes to scan.
 * @param key - Property key under node data storing attached items array.
 * @returns Array of objects containing the resource item and its owner node's label.
 */
export const extractAttachedResources = <T>(
  nodes: Node[],
  key: string
): { item: T; ownerLabel: string }[] => {
  const result: { item: T; ownerLabel: string }[] = [];
  nodes.forEach((n) => {
    const list = n.data?.[key];
    if (Array.isArray(list)) {
      list.forEach((item: T) => {
        result.push({ item, ownerLabel: (n.data?.label as string) || n.id });
      });
    }
  });
  return result;
};

/**
 * Computes standard Kubernetes pod ready status string and human-readable status text.
 *
 * @param rawStatus - Raw pod status string from node data.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @returns Object containing ready container ratio (e.g. '1/1') and display status.
 */
export const getPodDisplayStatus = (
  rawStatus: string | undefined,
  isSimulating: boolean
): { ready: string; displayStatus: string } => {
  const status = rawStatus || (isSimulating ? 'Running' : 'Pending');
  const ready = status === 'ready' || status === 'Running' ? '1/1' : '0/1';
  let displayStatus = status;
  if (status === 'ready') displayStatus = 'Running';
  if (status === 'pending') displayStatus = 'Pending';
  return { ready, displayStatus };
};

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
  const escapedSearch = searchQuery.replace(/[-/\\^$*+?.()|[\]{}]/g, String.raw`\$&`);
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


/**
 * Prints the environment variables injected from attached ConfigMaps and Secrets.
 *
 * @param data - K8s node data dictionary.
 * @param addActivityLog - Function callback to append log lines.
 */
export const printNodeEnvironment = (
  data: any,
  addActivityLog: (line: string) => void
) => {
  const configMaps = Array.isArray(data?.configMaps) ? data.configMaps : [];
  const secrets = Array.isArray(data?.secrets) ? data.secrets : [];

  const totalVars = configMaps.reduce((acc: number, cm: any) => acc + (cm.configData?.length || 0), 0) +
                    secrets.reduce((acc: number, sec: any) => acc + (sec.secretData?.length || 0), 0);

  if (totalVars === 0) {
    addActivityLog(`    Environment:  <none>`);
    return;
  }

  addActivityLog(`    Environment:`);
  configMaps.forEach((cm: any) => {
    (cm.configData || []).forEach((kv: any) => {
      addActivityLog(`      ${kv.key}:  <set to the key '${kv.key}' of config map '${cm.name}'>  Optional: false`);
    });
  });
  secrets.forEach((sec: any) => {
    (sec.secretData || []).forEach((kv: any) => {
      addActivityLog(`      ${kv.key}:  <set to the key '${kv.key}' in secret '${sec.name}'>  Optional: false`);
    });
  });
};

/**
 * Prints the container runtime environment variables including system variables and injected ConfigMaps & Secrets.
 *
 * @param node - Matched canvas node.
 * @param addActivityLog - Function callback to append log lines.
 */
export const printContainerEnv = (
  node: Node,
  addActivityLog: (line: string) => void
) => {
  const name = (node.data?.label as string) || node.id;
  const image = (node.data?.image as string) || 'nginx:latest';
  const configMaps = Array.isArray(node.data?.configMaps) ? node.data.configMaps : [];
  const secrets = Array.isArray(node.data?.secrets) ? node.data.secrets : [];

  addActivityLog(`KUBERNETES_SERVICE_PORT=443`);
  addActivityLog(`KUBERNETES_PORT=tcp://10.96.0.1:443`);
  addActivityLog(`HOSTNAME=${name}`);
  addActivityLog(`SHLVL=1`);
  addActivityLog(`HOME=/root`);
  addActivityLog(`TERM=xterm`);
  addActivityLog(`KUBERNETES_PORT_443_TCP_ADDR=10.96.0.1`);
  addActivityLog(`PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`);
  addActivityLog(`KUBERNETES_PORT_443_TCP_PORT=443`);
  addActivityLog(`KUBERNETES_PORT_443_TCP_PROTO=tcp`);
  addActivityLog(`KUBERNETES_SERVICE_PORT_HTTPS=443`);
  addActivityLog(`KUBERNETES_PORT_443_TCP=tcp://10.96.0.1:443`);
  addActivityLog(`KUBERNETES_SERVICE_HOST=10.96.0.1`);
  addActivityLog(`IMAGE=${image}`);

  configMaps.forEach((cm: any) => {
    (cm.configData || []).forEach((kv: any) => {
      addActivityLog(`${kv.key}=${kv.value}`);
    });
  });

  secrets.forEach((sec: any) => {
    (sec.secretData || []).forEach((kv: any) => {
      addActivityLog(`${kv.key}=${kv.value}`);
    });
  });
};

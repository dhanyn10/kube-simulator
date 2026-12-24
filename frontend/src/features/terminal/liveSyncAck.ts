/**
 * Acknowledgment lines for canvas-originated live commands.
 *
 * During Play mode the UI mirrors canvas mutations into the terminal using
 * `kubectl ...`-style commands (see `lib/liveCommands.ts`). Several of those
 * commands have no terminal handler because the UI already applied the change
 * (for example ConfigMap/Secret data is not recoverable from the command text).
 * Echoing "command not found" for them is misleading, so this module turns
 * those live-only shapes into realistic kubectl success output.
 */

import { splitTokens } from '@/lib/utils';

const RESOURCE_DISPLAY_NAMES: Record<string, string> = {
  deployment: 'deployment.apps',
  statefulset: 'statefulset.apps',
  replicaset: 'replicaset.apps',
  role: 'role.rbac.authorization.k8s.io',
  clusterrole: 'clusterrole.rbac.authorization.k8s.io',
};

const displayKind = (kind: string): string => RESOURCE_DISPLAY_NAMES[kind] || kind;

const readOptionValue = (cmd: string, prefix: string): string | null => {
  const token = splitTokens(cmd).find((part) => part.startsWith(prefix));
  return token ? token.slice(prefix.length) : null;
};

const CREATE_MATCHERS: Array<{ pattern: RegExp; format: (match: RegExpExecArray) => string }> = [
  {
    pattern: /^kubectl\s+create\s+role\s+([a-z0-9-]+)/i,
    format: (m) => `role.rbac.authorization.k8s.io/${m[1]} created`,
  },
  {
    pattern: /^kubectl\s+create\s+secret\s+generic\s+([a-z0-9-]+)/i,
    format: (m) => `secret/${m[1]} created`,
  },
  {
    pattern: /^kubectl\s+create\s+([a-z0-9-]+)\s+([a-z0-9-]+)/i,
    format: (m) => `${displayKind(m[1].toLowerCase())}/${m[2]} created`,
  },
];

/**
 * Formats a kubectl-style success line for a live command that has no terminal
 * handler. Returns a generic "applied from canvas" line for unknown shapes.
 *
 * @param cmd - The live command string emitted by the UI.
 * @returns A single success log line (never an error line).
 */
export const formatLiveSyncAck = (cmd: string): string => {
  const trimmed = cmd.trim();

  for (const { pattern, format } of CREATE_MATCHERS) {
    const match = pattern.exec(trimmed);
    if (match) return format(match);
  }

  if (/^kubectl\s+autoscale\b/i.test(trimmed)) {
    const name = readOptionValue(trimmed, '--name=');
    if (name) return `horizontalpodautoscaler.autoscaling/${name} autoscaled`;
  }

  if (/^kubectl\s+expose\b/i.test(trimmed)) {
    const name = readOptionValue(trimmed, '--name=');
    if (name) return `service/${name} exposed`;
  }

  const deleteMatch = /^kubectl\s+delete\s+([a-z0-9-]+)\s+([a-z0-9-]+)/i.exec(trimmed);
  if (deleteMatch) {
    return `${displayKind(deleteMatch[1].toLowerCase())}/${deleteMatch[2]} deleted`;
  }

  return `Applied from canvas: ${trimmed}`;
};

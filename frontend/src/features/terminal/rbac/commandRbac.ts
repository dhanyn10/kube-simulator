import type { CommandContext } from '../commandContext';
import { checkRbacPermission } from './permissions';

const RESOURCE_ALIASES: Record<string, string> = {
  pod: 'pods',
  pods: 'pods',
  deploy: 'deployments',
  deployment: 'deployments',
  deployments: 'deployments',
  rs: 'replicasets',
  replicaset: 'replicasets',
  replicasets: 'replicasets',
  svc: 'services',
  service: 'services',
  services: 'services',
  cm: 'configmaps',
  configmap: 'configmaps',
  configmaps: 'configmaps',
  secret: 'secrets',
  secrets: 'secrets',
  role: 'roles',
  roles: 'roles',
  rb: 'roles',
  rolebinding: 'roles',
  rolebindings: 'roles',
};

/**
 * Normalizes raw CLI resource string input into a standard resource category name.
 */
const normalizeResourceName = (raw: string): string => {
  const key = raw.toLowerCase();
  return RESOURCE_ALIASES[key] || key;
};

/**
 * Extracts action verb and resource category from a kubectl command.
 */
export const deriveVerbAndResource = (cmd: string): { verb: 'get' | 'list' | 'delete' | 'update' | 'create'; resource: string } | null => {
  const trimmed = cmd.trim();

  const getMatch = /^kubectl\s+get\s+([a-z0-9-]+)\b/i.exec(trimmed);
  if (getMatch) {
    return { verb: 'get', resource: normalizeResourceName(getMatch[1]) };
  }

  const deleteMatch = /^kubectl\s+delete\s+([a-z0-9-]+)\b/i.exec(trimmed);
  if (deleteMatch) {
    return { verb: 'delete', resource: normalizeResourceName(deleteMatch[1]) };
  }

  // Mutating subcommands authorize against the target kind (e.g. `pod/web` needs
  // pod permissions), falling back to deployments when no `<kind>/` is present.
  const mutateMatch = /^kubectl\s+(?:scale|set\s+image|set\s+resources|rollout)\s+([a-z0-9-]+)\//i.exec(trimmed);
  if (mutateMatch) {
    return { verb: 'update', resource: normalizeResourceName(mutateMatch[1]) };
  }
  if (/^kubectl\s+(?:scale|set\s+image|set\s+resources|rollout)\b/i.test(trimmed)) {
    return { verb: 'update', resource: 'deployments' };
  }

  const describeMatch = /^kubectl\s+describe\s+([a-z0-9-]+)\b/i.exec(trimmed);
  if (describeMatch) {
    return { verb: 'get', resource: normalizeResourceName(describeMatch[1]) };
  }

  if (/^kubectl\s+logs\b/i.test(trimmed)) {
    return { verb: 'get', resource: 'pods' };
  }

  return null;
};

/**
 * Performs API Server Auth & Authz evaluation before executing operational kubectl commands.
 *
 * @param cmd - Executed command string.
 * @param ctx - CommandContext object.
 * @returns True if allowed or non-RBAC command, false if forbidden.
 */
export const evaluateRbacForCommand = (cmd: string, ctx: CommandContext): boolean => {
  const derived = deriveVerbAndResource(cmd);
  if (!derived) return true;

  const allowed = checkRbacPermission(ctx, derived.verb, derived.resource);
  if (allowed) {
    const store = ctx.getStoreState();
    const activeUser = store.activeIdentity || 'system:admin';
    ctx.addActivityLog(`[API Server Auth] Certificate / Token Verified for User: "${activeUser}"`);
  }
  return allowed;
};

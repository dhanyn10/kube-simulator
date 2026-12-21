import type { KubeIAMUser } from '@/types';
import type { CommandContext } from '../commandContext';

/**
 * Evaluates whether an IAM user's policies allow a specific verb and resource.
 */
const checkIamPolicy = (
  user: KubeIAMUser,
  verb: string,
  resource: string
): boolean => {
  const policies = user.policies.map((p) => p.name);
  if (policies.includes('AdministratorAccess')) {
    return true;
  }
  if (verb === 'get' || verb === 'list') {
    return policies.length > 0;
  }
  if (policies.includes('PowerUserAccess')) {
    return true;
  }

  const res = resource.toLowerCase();
  const isDevAllowed = ['pods', 'deployments', 'replicasets', 'configmaps', 'secrets'].includes(res) && policies.includes('ContainerDeveloperPolicy');
  const isNetAllowed = ['services', 'ingresses'].includes(res) && policies.includes('NetworkingAdminPolicy');
  const isStorageAllowed = ['pvcs'].includes(res) && policies.includes('StorageAdminPolicy');

  return isDevAllowed || isNetAllowed || isStorageAllowed;
};

/**
 * Evaluates whether a role rule permits a target resource and verb.
 */
const isRuleMatching = (rule: any, targetRes: string, verb: string): boolean => {
  const resources = rule.resources || [];
  const verbs = rule.verbs || [];
  const resMatch = resources.includes('*') || resources.includes(targetRes);
  const verbMatch = verbs.includes('*') || verbs.includes(verb);
  return resMatch && verbMatch;
};

/**
 * Evaluates whether a canvas role assigned to activeUser permits a target resource and verb.
 */
const isRoleMatchingUser = (role: any, activeUser: string, targetRes: string, verb: string): boolean => {
  if (!role.assignedUsers?.includes(activeUser)) return false;
  const rules = role.rules || [];
  return rules.some((rule: any) => isRuleMatching(rule, targetRes, verb));
};

/**
 * Evaluates whether canvas attached node roles allow a user verb and resource.
 */
const checkCanvasRoles = (
  nodes: readonly any[],
  activeUser: string,
  verb: string,
  resource: string
): boolean => {
  const targetRes = resource.toLowerCase();
  for (const node of nodes) {
    const roles = node.data?.roles;
    if (!Array.isArray(roles)) continue;
    if (roles.some((role) => isRoleMatchingUser(role, activeUser, targetRes, verb))) {
      return true;
    }
  }
  return false;
};

/**
 * Checks if the active identity has permission for a specific Kubernetes verb and resource.
 */
export const checkRbacPermission = (
  ctx: CommandContext,
  verb: 'get' | 'list' | 'delete' | 'update' | 'create',
  resource: string
): boolean => {
  const store = ctx.getStoreState();
  const activeUser = store.activeIdentity || 'system:admin';

  if (activeUser === 'system:admin' || activeUser === 'kubernetes-admin') {
    return true;
  }

  const iamUsers: KubeIAMUser[] = store.iamUsers || [];
  const userObj = iamUsers.find((u) => u.username === activeUser);

  const isAllowedByPolicy = userObj ? checkIamPolicy(userObj, verb, resource) : false;
  const isAllowedByCanvasRole = checkCanvasRoles(ctx.nodes, activeUser, verb, resource);

  if (isAllowedByPolicy || isAllowedByCanvasRole) {
    return true;
  }

  ctx.addActivityLog(`[API Server Auth] Certificate / Token Verified for User: "${activeUser}"`);
  ctx.addActivityLog(`Error from server (Forbidden): ${resource} is forbidden: User "${activeUser}" cannot ${verb} resource "${resource}" in API group ""`);
  return false;
};

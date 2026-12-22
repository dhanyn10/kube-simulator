/**
 * RBAC Role, ClusterRole, RoleBinding, and ClusterRoleBinding manifest builders.
 */

import type { Role, ClusterRole, RoleBinding, ClusterRoleBinding } from 'kubernetes-types/rbac/v1';
import { sanitizeName } from './sharedPrimitives';
import { getNamespace } from './sharedGraph';

/** Builds a Role or ClusterRole manifest from a canvas RBAC node. */
export const buildRoleManifest = (node: any, metadata: any): Role | ClusterRole => {
  const isClusterRole = node.data?.roleKind === 'ClusterRole' || (!metadata.namespace && node.data?.roleKind !== 'Role');
  const kind: 'Role' | 'ClusterRole' = isClusterRole ? 'ClusterRole' : 'Role';

  const rawRules = Array.isArray(node.data?.rules) && node.data.rules.length > 0
    ? node.data.rules
    : [{ apiGroups: [''], resources: ['pods'], verbs: ['get', 'list', 'watch'] }];

  const rules = rawRules.map((r: any) => ({
    apiGroups: Array.isArray(r.apiGroups) ? r.apiGroups : [''],
    resources: Array.isArray(r.resources) ? r.resources : ['pods'],
    verbs: Array.isArray(r.verbs) ? r.verbs : ['get', 'list'],
  }));

  const roleMeta = { ...metadata };
  if (isClusterRole) {
    delete roleMeta.namespace;
  }

  return {
    apiVersion: 'rbac.authorization.k8s.io/v1' as const,
    kind,
    metadata: roleMeta,
    rules,
  } as Role | ClusterRole;
};

/** Resolves the namespace field for a RoleBinding subject. */
export const buildSubjectNamespace = (
  subject: any,
  isServiceAccount: boolean,
  defaultNamespace?: string
): Record<string, string> => {
  if (isServiceAccount) {
    return { namespace: subject.namespace || defaultNamespace || 'default' };
  }
  if (!subject.namespace) {
    return {};
  }
  return { namespace: subject.namespace };
};

const extractRoleSubjects = (
  rawAssignedUsers?: any[],
  rawSubjects?: any[],
  defaultNamespace?: string
): any[] => {
  const subjects: any[] = [];
  if (Array.isArray(rawAssignedUsers)) {
    rawAssignedUsers.forEach((u: string) => {
      if (u) subjects.push({ kind: 'User', name: u, apiGroup: 'rbac.authorization.k8s.io' });
    });
  }
  if (Array.isArray(rawSubjects)) {
    rawSubjects.forEach((s: any) => {
      if (typeof s === 'string' && s) {
        subjects.push({ kind: 'User', name: s, apiGroup: 'rbac.authorization.k8s.io' });
      } else if (s?.name) {
        const isSa = s.kind === 'ServiceAccount';
        subjects.push({
          kind: s.kind || 'User',
          name: s.name,
          apiGroup: isSa ? '' : 'rbac.authorization.k8s.io',
          ...buildSubjectNamespace(s, isSa, defaultNamespace),
        });
      }
    });
  }
  return subjects;
};

/** Builds a RoleBinding or ClusterRoleBinding for a Role node and its subjects. */
export const buildRoleBindingManifestForNode = (node: any, roleName: string, metadata: any): RoleBinding | ClusterRoleBinding | null => {
  const subjects = extractRoleSubjects(node.data?.assignedUsers, node.data?.subjects, metadata?.namespace);
  if (subjects.length === 0) return null;

  const isClusterRole = node.data?.roleKind === 'ClusterRole' || (!metadata.namespace && node.data?.roleKind !== 'Role');
  const bindingKind: 'RoleBinding' | 'ClusterRoleBinding' = isClusterRole && !metadata.namespace ? 'ClusterRoleBinding' : 'RoleBinding';
  const roleKind: 'Role' | 'ClusterRole' = isClusterRole ? 'ClusterRole' : 'Role';
  const bindingName = `${roleName}-binding`;

  const bindingMeta: any = { name: bindingName };
  if (metadata.namespace && bindingKind === 'RoleBinding') {
    bindingMeta.namespace = metadata.namespace;
  }

  return {
    apiVersion: 'rbac.authorization.k8s.io/v1' as const,
    kind: bindingKind,
    metadata: bindingMeta,
    subjects,
    roleRef: {
      kind: roleKind,
      name: roleName,
      apiGroup: 'rbac.authorization.k8s.io',
    },
  } as RoleBinding | ClusterRoleBinding;
};

/** Builds a Role or ClusterRole manifest for an attached RBAC item. */
export const buildAttachedRoleManifest = (
  roleItem: any,
  node: any,
  nodeMap: Map<string, any>
): Role | ClusterRole | null => {
  if (!roleItem) return null;
  const roleName = sanitizeName(roleItem.name) || 'attached-role';
  const namespace = getNamespace(node, nodeMap);
  const isClusterRole = roleItem.roleKind === 'ClusterRole' || (!namespace && roleItem.roleKind !== 'Role');
  const kind: 'Role' | 'ClusterRole' = isClusterRole ? 'ClusterRole' : 'Role';

  const metadata: any = { name: roleName };
  if (namespace && !isClusterRole) {
    metadata.namespace = namespace;
  }

  const rawRules = Array.isArray(roleItem.rules) && roleItem.rules.length > 0
    ? roleItem.rules
    : [{ apiGroups: [''], resources: ['pods'], verbs: ['get', 'list', 'watch'] }];

  const rules = rawRules.map((r: any) => ({
    apiGroups: Array.isArray(r.apiGroups) ? r.apiGroups : [''],
    resources: Array.isArray(r.resources) ? r.resources : ['pods'],
    verbs: Array.isArray(r.verbs) ? r.verbs : ['get', 'list'],
  }));

  return {
    apiVersion: 'rbac.authorization.k8s.io/v1' as const,
    kind,
    metadata,
    rules,
  } as Role | ClusterRole;
};

/** Builds a RoleBinding manifest for an attached RoleBinding item. */
export const buildAttachedRoleBindingManifest = (
  rbItem: any,
  node: any,
  nodeMap: Map<string, any>
) => {
  if (!rbItem) return null;
  const bindingName = sanitizeName(rbItem.name) || 'attached-role-binding';
  const namespace = rbItem.namespace || getNamespace(node, nodeMap);
  const roleRefName = sanitizeName(rbItem.roleRef) || 'attached-role';

  const subjects = extractRoleSubjects(undefined, rbItem.subjects, namespace);
  if (subjects.length === 0) {
    subjects.push({ kind: 'User', name: 'app-user', apiGroup: 'rbac.authorization.k8s.io' });
  }

  const metadata: any = { name: bindingName };
  if (namespace) {
    metadata.namespace = namespace;
  }

  return {
    apiVersion: 'rbac.authorization.k8s.io/v1' as const,
    kind: 'RoleBinding' as const,
    metadata,
    subjects,
    roleRef: {
      kind: 'Role',
      name: roleRefName,
      apiGroup: 'rbac.authorization.k8s.io',
    },
  };
};

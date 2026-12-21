/**
 * Manifest builders for resources attached to a workload or RBAC node.
 * Attached items are embedded in canvas data rather than represented as standalone nodes.
 */

import type { ConfigMap, Secret } from 'kubernetes-types/core/v1';
import type { HorizontalPodAutoscaler } from 'kubernetes-types/autoscaling/v2';
import type { VerticalPodAutoscaler } from './types';
import type { Role, ClusterRole, RoleBinding, ClusterRoleBinding } from 'kubernetes-types/rbac/v1';
import { sanitizeName, getNamespace, sanitizeConfigKey } from './shared';
import { resolveHpaReplicaBounds } from '@/features/workload/hpaConfig';

/** Builds a ConfigMap manifest for a ConfigMap attached to a workload. */
export const buildAttachedConfigMapManifest = (
  cmItem: any,
  node: any,
  nodeMap: Map<string, any>
): ConfigMap | null => {
  if (!cmItem) return null;
  const name = sanitizeName(cmItem.name) || 'configmap';
  const namespace = getNamespace(node, nodeMap);
  const metadata: Record<string, string> = { name };
  if (namespace) {
    metadata.namespace = namespace;
  }

  const data: Record<string, string> = {};
  if (Array.isArray(cmItem.configData)) {
    cmItem.configData.forEach((item: any) => {
      const key = sanitizeConfigKey(item?.key);
      if (key) {
        data[key] = String(item.value ?? '');
      }
    });
  }

  return {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata,
    data,
  };
};

/** Builds a Secret manifest for a Secret attached to a workload. */
export const buildAttachedSecretManifest = (
  secretItem: any,
  node: any,
  nodeMap: Map<string, any>
): Secret | null => {
  if (!secretItem) return null;
  const name = sanitizeName(secretItem.name) || 'secret';
  const namespace = getNamespace(node, nodeMap);
  const metadata: Record<string, string> = { name };
  if (namespace) {
    metadata.namespace = namespace;
  }

  const stringData: Record<string, string> = {};
  const items = secretItem.secretData || secretItem.configData;
  if (Array.isArray(items)) {
    items.forEach((item: any) => {
      const key = sanitizeConfigKey(item?.key);
      if (key) {
        stringData[key] = String(item.value ?? '');
      }
    });
  }

  return {
    apiVersion: 'v1' as const,
    kind: 'Secret' as const,
    metadata,
    type: 'Opaque',
    stringData,
  };
};

/** Builds autoscaling/v2 metric targets for an attached HPA. */
export const buildAttachedHpaMetrics = (hpaItem: any): any[] => {
  const metrics: any[] = [];
  const targetCpu = Number(hpaItem.targetCPU);

  if (Number.isFinite(targetCpu) && targetCpu > 0) {
    metrics.push({
      type: 'Resource',
      resource: {
        name: 'cpu',
        target: {
          type: 'Utilization',
          averageUtilization: targetCpu,
        },
      },
    });
  }

  if (hpaItem.targetMemory != null && Number(hpaItem.targetMemory) > 0) {
    metrics.push({
      type: 'Resource',
      resource: {
        name: 'memory',
        target: {
          type: 'Utilization',
          averageUtilization: Number(hpaItem.targetMemory),
        },
      },
    });
  }

  return metrics;
};

/** Builds an HPA manifest for an HPA attached to a supported workload. */
export const buildAttachedHpaManifest = (
  hpaItem: any,
  node: any,
  nodeMap: Map<string, any>
): HorizontalPodAutoscaler | null => {
  if (!hpaItem) return null;

  // A bare Pod cannot be scaled by an HPA; only controller-managed workloads can.
  const HPA_SCALE_TARGET_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);
  const isSupportedTarget = HPA_SCALE_TARGET_TYPES.has(node.type);
  if (!isSupportedTarget) return null;

  const hpaName = sanitizeName(hpaItem.name) || `${sanitizeName(node.data?.label || node.id)}-hpa`;
  const namespace = getNamespace(node, nodeMap);
  const metadata: Record<string, string> = { name: hpaName };
  if (namespace) {
    metadata.namespace = namespace;
  }

  const workloadKind = node.type;
  const workloadName = sanitizeName(node.data?.label) || node.id;
  const { minReplicas, maxReplicas } = resolveHpaReplicaBounds(hpaItem);
  const metrics = buildAttachedHpaMetrics(hpaItem);

  const spec: HorizontalPodAutoscaler['spec'] = {
    scaleTargetRef: {
      apiVersion: 'apps/v1',
      kind: workloadKind,
      name: workloadName,
    },
    minReplicas,
    maxReplicas,
  };
  if (metrics.length > 0) {
    spec.metrics = metrics;
  }

  return {
    apiVersion: 'autoscaling/v2' as const,
    kind: 'HorizontalPodAutoscaler' as const,
    metadata,
    spec,
  };
};

/** Workload kinds a VPA can target (a bare Pod cannot be updated by a VPA). */
const VPA_SCALE_TARGET_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/** Builds an autoscaling.k8s.io/v1 VerticalPodAutoscaler for a workload-attached VPA. */
export const buildAttachedVpaManifest = (
  vpaItem: any,
  node: any,
  nodeMap: Map<string, any>
): VerticalPodAutoscaler | null => {
  if (!vpaItem) return null;

  // VPA targets a workload's pod template, not a bare Pod.
  if (!VPA_SCALE_TARGET_TYPES.has(node.type)) return null;

  const vpaName = sanitizeName(vpaItem.name) || `${sanitizeName(node.data?.label || node.id)}-vpa`;
  const namespace = getNamespace(node, nodeMap);
  const metadata: { name: string; namespace?: string } = { name: vpaName };
  if (namespace) {
    metadata.namespace = namespace;
  }

  const workloadKind = node.type;
  const workloadName = sanitizeName(node.data?.label) || node.id;
  const updateMode =
    vpaItem.updateMode === 'Initial' ||
    vpaItem.updateMode === 'Recreate' ||
    vpaItem.updateMode === 'Auto'
      ? vpaItem.updateMode
      : 'Off';

  return {
    apiVersion: 'autoscaling.k8s.io/v1' as const,
    kind: 'VerticalPodAutoscaler' as const,
    metadata,
    spec: {
      targetRef: {
        apiVersion: 'apps/v1',
        kind: workloadKind,
        name: workloadName,
      },
      updatePolicy: { updateMode },
    },
  };
};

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

/** Sort order used when serializing mixed Kubernetes resource kinds. */
export const KIND_ORDER: Record<string, number> = {
  Namespace: 1,
  CustomResourceDefinition: 2,
  ClusterRole: 10,
  Role: 11,
  ClusterRoleBinding: 12,
  RoleBinding: 13,
  ConfigMap: 20,
  Secret: 21,
  StorageClass: 25,
  PersistentVolume: 26,
  PersistentVolumeClaim: 27,
  LimitRange: 28,
  ResourceQuota: 29,
  Deployment: 30,
  StatefulSet: 31,
  ReplicaSet: 32,
  DaemonSet: 33,
  Pod: 34,
  Job: 35,
  CronJob: 36,
  Service: 40,
  Ingress: 50,
  HorizontalPodAutoscaler: 60,
  VerticalPodAutoscaler: 61,
};


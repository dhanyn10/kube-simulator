/**
 * Attached ConfigMap, Secret, and autoscaler (HPA/VPA) manifest builders.
 */

import type { ConfigMap, Secret } from 'kubernetes-types/core/v1';
import type { HorizontalPodAutoscaler } from 'kubernetes-types/autoscaling/v2';
import type { VerticalPodAutoscaler } from './types';
import { sanitizeName, sanitizeConfigKey } from './sharedPrimitives';
import { getNamespace } from './sharedGraph';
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

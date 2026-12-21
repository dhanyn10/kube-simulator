/**
 * Standalone manifest builders for configuration, storage, and autoscaling resources.
 * These helpers translate canvas node fields into Kubernetes API shapes.
 */

import type { HorizontalPodAutoscaler } from 'kubernetes-types/autoscaling/v2';
import type { VerticalPodAutoscaler } from './types';
import { logger } from '@/features/logging/logger';
import { sanitizeName, sanitizeConfigKey } from './shared';
import { findNodeInEdgesByType, matchesNodeReference } from './networking';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS } from '@/features/workload/hpaConfig';

/** Builds a standalone ConfigMap manifest from a canvas node. */
export const buildConfigMapManifest = (node: any, metadata: any) => {
  const manifest: Record<string, any> = {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata,
  };
  if (node.data.yamlSettings?.data === false) {
    return manifest;
  }

  const configData: Record<string, string> = {};
  if (Array.isArray(node.data.configData)) {
    node.data.configData.forEach((kv: any) => {
      const key = sanitizeConfigKey(kv?.key);
      if (key) configData[key] = kv.value || '';
    });
  }
  manifest.data = configData;
  return manifest;
};

/** Builds a standalone Opaque Secret manifest from a canvas node. */
export const buildSecretManifest = (node: any, metadata: any) => {
  const manifest: Record<string, any> = {
    apiVersion: 'v1',
    kind: 'Secret',
    metadata,
    type: 'Opaque',
  };
  if (node.data.yamlSettings?.data === false) {
    return manifest;
  }

  const stringData: Record<string, string> = {};
  const items = Array.isArray(node.data?.secretData) && node.data.secretData.length > 0
    ? node.data.secretData
    : node.data?.configData;

  if (Array.isArray(items)) {
    items.forEach((kv: any) => {
      const key = sanitizeConfigKey(kv?.key);
      if (key) stringData[key] = kv.value || '';
    });
  }
  manifest.stringData = stringData;
  return manifest;
};

/** Builds a PersistentVolumeClaim manifest from a canvas PVC node. */
export const buildPvcManifest = (node: any, metadata: any) => ({
  apiVersion: 'v1',
  kind: 'PersistentVolumeClaim',
  metadata,
  spec: {
    accessModes: [node.data.accessMode || 'ReadWriteOnce'],
    storageClassName:
      node.data.yamlSettings?.storageClass !== false
        ? node.data.storageClass || 'standard'
        : undefined,
    resources: { requests: { storage: node.data.storageCapacity || '1Gi' } },
  },
});

/**
 * Returns `true` if a PVC node is used as a `volumeClaimTemplates` entry by a connected StatefulSet.
 *
 * @param pvcNode - The PVC node to check.
 * @param allNodes - All nodes in the canvas.
 * @param allEdges - All edges in the canvas.
 * @returns `true` if the PVC is a StatefulSet volumeClaimTemplate.
 */
export const isStatefulSetVolumeClaimTemplate = (
  pvcNodeId: string,
  nodeMap: Map<string, any>,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap?: Map<string, any[]>
): boolean => {
  const isStatefulNode = (n: any): boolean => {
    if (!n) return false;
    if (n.type === 'StatefulSet' || n.data?.workloadType === 'StatefulSet') return true;
    if (n.parentId) {
      const parent = nodeMap.get(n.parentId);
      if (parent?.type === 'StatefulSet' || parent?.data?.workloadType === 'StatefulSet') return true;
    }
    return false;
  };

  const incoming = targetEdgeMap.get(pvcNodeId) || [];
  for (const edge of incoming) {
    if (isStatefulNode(nodeMap.get(edge.source))) {
      return true;
    }
  }
  if (sourceEdgeMap) {
    const outgoing = sourceEdgeMap.get(pvcNodeId) || [];
    for (const edge of outgoing) {
      if (isStatefulNode(nodeMap.get(edge.target))) {
        return true;
      }
    }
  }
  return false;
};

/** Workload kinds that can be targeted by an HPA. */
export const HPA_SCALE_TARGET_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/** Finds the workload targeted by an HPA through edges or explicit configuration. */
export const findHpaScaleTarget = (
  hpaId: string,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
) => {
  const outgoingTarget = findNodeInEdgesByType(
    sourceEdgeMap.get(hpaId) || [],
    nodeMap,
    'target',
    HPA_SCALE_TARGET_TYPES
  );
  if (outgoingTarget) return outgoingTarget;

  if (targetEdgeMap) {
    const incomingTarget = findNodeInEdgesByType(
      targetEdgeMap.get(hpaId) || [],
      nodeMap,
      'source',
      HPA_SCALE_TARGET_TYPES
    );
    if (incomingTarget) return incomingTarget;
  }

  const hpaNode = nodeMap.get(hpaId);
  const explicitTarget = hpaNode?.data?.targetWorkload || hpaNode?.data?.scaleTargetName;
  if (!explicitTarget) return null;

  const sanitizedTarget = sanitizeName(explicitTarget);
  return (
    Array.from(nodeMap.values()).find(
      (candidate) =>
        HPA_SCALE_TARGET_TYPES.has(candidate.type) &&
        matchesNodeReference(candidate, explicitTarget, sanitizedTarget)
    ) ?? null
  );
};

/** Builds autoscaling/v2 CPU and memory metric targets for an HPA. */
export const buildHpaMetrics = (data: any) => {
  const metrics: any[] = [];

  if (data?.yamlSettings?.targetCPU !== false && data?.targetCPU != null) {
    const targetCpuUtilization = Number(data.targetCPU);
    metrics.push({
      type: 'Resource',
      resource: {
        name: 'cpu',
        target: {
          type: 'Utilization',
          averageUtilization: targetCpuUtilization,
        },
      },
    });
  }

  if (data?.yamlSettings?.targetMemory !== false && data?.targetMemory != null) {
    metrics.push({
      type: 'Resource',
      resource: {
        name: 'memory',
        target: {
          type: 'Utilization',
          averageUtilization: Number(data.targetMemory),
        },
      },
    });
  }

  return metrics;
};

/** Builds an HPA manifest and returns null when no valid scale target exists. */
export const buildHpaManifest = (
  node: any,
  metadata: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
) => {
  const targetWorkload = findHpaScaleTarget(node.id, nodeMap, sourceEdgeMap, targetEdgeMap);
  if (!targetWorkload) {
    logger.warn(
      `[YAML Export] Skipped HPA "${node.data?.label || node.id}": no Deployment, StatefulSet, or ReplicaSet target is connected.`
    );
    return null;
  }

  const workloadKind = targetWorkload.type;
  const workloadName = sanitizeName(targetWorkload.data?.label) || targetWorkload.id;

  const spec = {
    scaleTargetRef: {
      apiVersion: 'apps/v1',
      kind: workloadKind,
      name: workloadName,
    },
  } as HorizontalPodAutoscaler['spec'];

  if (node.data?.yamlSettings?.replicas !== false) {
    spec.minReplicas = node.data?.minReplicas ?? HPA_DEFAULT_MIN_REPLICAS;
    spec.maxReplicas = node.data?.maxReplicas ?? HPA_DEFAULT_MAX_REPLICAS;
  }

  const metrics = buildHpaMetrics(node.data);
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

/** Builds a standalone autoscaling.k8s.io/v1 VerticalPodAutoscaler node manifest. */
export const buildVpaManifest = (
  node: any,
  metadata: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap?: Map<string, any[]>
): VerticalPodAutoscaler | null => {
  const targetWorkload = findHpaScaleTarget(node.id, nodeMap, sourceEdgeMap, targetEdgeMap);
  if (!targetWorkload) {
    logger.warn(
      `[YAML Export] Skipped VPA "${node.data?.label || node.id}": no Deployment, StatefulSet, or ReplicaSet target is connected.`
    );
    return null;
  }

  const workloadKind = targetWorkload.type;
  const workloadName = sanitizeName(targetWorkload.data?.label) || targetWorkload.id;
  const rawMode = node.data?.updateMode;
  const updateMode =
    rawMode === 'Initial' || rawMode === 'Recreate' || rawMode === 'Auto' ? rawMode : 'Off';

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


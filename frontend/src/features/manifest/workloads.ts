/**
 * Pod, Deployment, ReplicaSet, and StatefulSet manifest builders.
 * Shared pod-spec construction is delegated to the helpers in `shared.ts`.
 */

import { sanitizeName, resolveManifestName, resolveManifestReplicas, createPodSpec, getWorkloadTargetIDs, getWorkloadEffectiveData, resolveEffectiveWorkloadKind, resolveStatefulSetServiceName, getConnectedPvcNodes } from './shared';

/** Builds a StatefulSet manifest, including volume claim templates for connected PVCs. */
export const buildStatefulSetManifest = (
  node: any,
  metadata: any,
  name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
) => {
  const replicas = resolveManifestReplicas(node.data.replicas);
  const targetIDs = getWorkloadTargetIDs(node, nodeMap);
  const effectiveData = getWorkloadEffectiveData(node, nodeMap);
  const podSpec = createPodSpec(
    effectiveData,
    targetIDs,
    targetEdgeMap,
    sourceEdgeMap,
    nodeMap,
    true,
    true
  );

  const pvcNodes = getConnectedPvcNodes(targetIDs, sourceEdgeMap, targetEdgeMap, nodeMap);

  let volumeClaimTemplates: any[] | undefined;
  if (pvcNodes.length > 0) {
    const vctVolumeMounts: any[] = [];
    volumeClaimTemplates = pvcNodes.map((pvcNode, index) => {
      const rawLabel = pvcNode.data?.label;
      const sanitized = sanitizeName(rawLabel || 'data');
      const pvcName = sanitized || (rawLabel ? resolveManifestName(pvcNode) : `data-${index}`);
      vctVolumeMounts.push({
        name: pvcName,
        mountPath: pvcNodes.length === 1 ? '/data' : `/data-${index}`,
      });
      return {
        apiVersion: 'v1',
        kind: 'PersistentVolumeClaim',
        metadata: { name: pvcName },
        spec: {
          accessModes: [pvcNode.data?.accessMode || 'ReadWriteOnce'],
          storageClassName:
            pvcNode.data?.yamlSettings?.storageClass !== false
              ? pvcNode.data?.storageClass || 'standard'
              : undefined,
          resources: { requests: { storage: pvcNode.data?.storageCapacity || '1Gi' } },
        },
      };
    });

    podSpec.volumes = undefined;
    podSpec.containers[0].volumeMounts = vctVolumeMounts;
  }

  const serviceName = resolveStatefulSetServiceName(
    node,
    name,
    targetEdgeMap,
    sourceEdgeMap,
    nodeMap
  );

  const stsLabels = metadata?.labels ? { ...metadata.labels, app: name } : { app: name };

  return {
    apiVersion: 'apps/v1',
    kind: 'StatefulSet',
    metadata: {
      ...metadata,
      labels: stsLabels,
    },
    spec: {
      serviceName,
      replicas,
      selector: { matchLabels: { app: name } },
      template: {
        metadata: { labels: stsLabels },
        spec: podSpec,
      },
      volumeClaimTemplates,
    },
  };
};

/** Builds a Pod, Deployment, ReplicaSet, or StatefulSet manifest for a workload node. */
export const buildPodOrDeploymentManifest = (
  node: any,
  metadata: any,
  name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
) => {
  const replicas = resolveManifestReplicas(node.data?.replicas);
  const effectiveKind = resolveEffectiveWorkloadKind(node);

  if (effectiveKind === 'StatefulSet') {
    return buildStatefulSetManifest(node, metadata, name, targetEdgeMap, sourceEdgeMap, nodeMap);
  }

  const isDeployment = effectiveKind === 'Deployment';
  const isReplicaSet = effectiveKind === 'ReplicaSet';
  const isController = isDeployment || isReplicaSet || replicas > 1;

  const targetIDs = getWorkloadTargetIDs(node, nodeMap);
  const effectiveData = getWorkloadEffectiveData(node, nodeMap);
  const podSpec = createPodSpec(
    effectiveData,
    targetIDs,
    targetEdgeMap,
    sourceEdgeMap,
    nodeMap,
    isController,
    false
  );

  const workloadLabels = metadata?.labels ? { ...metadata.labels, app: name } : { app: name };
  const workloadMetadata = {
    ...metadata,
    labels: workloadLabels,
  };

  if (isController) {
    const kind = isReplicaSet || node.type === 'Pod' ? 'ReplicaSet' : 'Deployment';
    return {
      apiVersion: 'apps/v1',
      kind,
      metadata: workloadMetadata,
      spec: {
        replicas,
        selector: { matchLabels: { app: name } },
        template: {
          metadata: { labels: workloadLabels },
          spec: podSpec,
        },
      },
    };
  }

  return {
    apiVersion: 'v1',
    kind: 'Pod',
    metadata: workloadMetadata,
    spec: podSpec,
  };
};


/**
 * Persistent volume claim discovery and volume config helpers for workloads.
 */

import { resolveManifestName, sanitizeName } from './sharedPrimitives';

/** Finds PVC nodes connected to any of the supplied workload ids. */
export const getConnectedPvcNodes = (
  targetIDs: string[],
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): any[] => {
  const pvcNodes: any[] = [];
  const seenIds = new Set<string>();

  const addIfPvc = (n: any) => {
    if (n?.type === 'PVC' && !seenIds.has(n.id)) {
      seenIds.add(n.id);
      pvcNodes.push(n);
    }
  };

  targetIDs.forEach((id) => {
    const outgoing = sourceEdgeMap.get(id) || [];
    outgoing.forEach((edge) => addIfPvc(nodeMap.get(edge.target)));

    const incoming = targetEdgeMap.get(id) || [];
    incoming.forEach((edge) => addIfPvc(nodeMap.get(edge.source)));
  });

  return pvcNodes;
};

/** Builds pod volume and volumeMount entries for connected PVCs. */
const getVolumeConfigForWorkload = (
  pvcNodes: any[]
): { volumes?: any[]; volumeMounts?: any[] } => {
  if (pvcNodes.length === 0) return {};

  const volumes: any[] = [];
  const volumeMounts: any[] = [];

  pvcNodes.forEach((pvcNode, index) => {
    const rawLabel = pvcNode.data?.label;
    const sanitized = sanitizeName(rawLabel || 'data');
    const pvcName = sanitized || (rawLabel ? resolveManifestName(pvcNode) : `data-${index}`);
    const volName = `vol-${pvcName}`;
    const mountPath = pvcNodes.length === 1 ? '/data' : `/data-${index}`;

    volumes.push({
      name: volName,
      persistentVolumeClaim: {
        claimName: pvcName,
      },
    });

    volumeMounts.push({
      name: volName,
      mountPath,
    });
  });

  return { volumes, volumeMounts };
};

/** Attaches connected PVC volumes and mounts to a pod spec. */
export const applyVolumeConfig = (
  spec: any,
  container: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): void => {
  const pvcNodes = getConnectedPvcNodes(targetIDs, sourceEdgeMap, targetEdgeMap, nodeMap);
  const { volumes, volumeMounts } = getVolumeConfigForWorkload(pvcNodes);
  if (volumeMounts && volumeMounts.length > 0) {
    container.volumeMounts = volumeMounts;
  }
  if (volumes && volumes.length > 0) {
    spec.volumes = volumes;
  }
};

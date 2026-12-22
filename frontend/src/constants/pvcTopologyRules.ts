/** Returns true when a node is a StatefulSet. */
export const isStatefulSetResource = (
  type?: string,
  data?: Record<string, any>
): boolean => {
  return type === 'StatefulSet' || data?.workloadType === 'StatefulSet';
};

/**
 * Validates whether connecting a PVC node to a workload violates volumeClaimTemplate topology rules.
 * A PVC node absorbed as a StatefulSet volumeClaimTemplate cannot be shared with standalone workloads
 * (Deployment, ReplicaSet, Pod) or another StatefulSet.
 */
export const checkPvcTemplateTopologyConflict = (
  pvcNode: { id: string; type?: string; data?: Record<string, any> },
  workloadNode: { id: string; type?: string; data?: Record<string, any> },
  existingConnectedWorkloads: Array<{ id: string; type?: string; data?: Record<string, any> }>
): string | null => {
  const pvcLabel = pvcNode.data?.label || pvcNode.id;
  const isTargetStatefulSet = isStatefulSetResource(workloadNode.type, workloadNode.data);

  for (const existing of existingConnectedWorkloads) {
    if (existing.id === workloadNode.id) continue;
    const isExistingStatefulSet = isStatefulSetResource(existing.type, existing.data);
    const existingLabel = existing.data?.label || existing.id;
    const currentLabel = workloadNode.data?.label || workloadNode.id;

    if (isTargetStatefulSet) {
      return `Volume Claim Template Conflict: PVC "${pvcLabel}" cannot be connected to StatefulSet "${currentLabel}" while already connected to "${existingLabel}".`;
    }
    if (isExistingStatefulSet) {
      return `Volume Claim Template Conflict: PVC "${pvcLabel}" is claimed as a StatefulSet volumeClaimTemplate by "${existingLabel}" and cannot be connected to "${currentLabel}".`;
    }
  }

  return null;
};

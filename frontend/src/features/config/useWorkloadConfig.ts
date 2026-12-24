/**
 * Hook and helpers for Workload configuration management.
 */

import { useFlowStore } from '@/store';
import { stripPodHashSuffix } from '@/lib/utils';
import { checkWorkloadConnectedPvc, checkWorkloadHpaStatus } from './workloadConfigHelpers';

/**
 * Calculates the total replicas for a given node,
 * considering pod groups and controllers.
 */
export const getReplicaValue = (selectedNode: any, nodes: any[]): number => {
  const { data, type, parentId } = selectedNode;
  if (type === 'Pod' && parentId) {
    const parent = nodes.find((n) => n.id === parentId);
    if (parent && (parent.type === 'Deployment' || parent.type === 'StatefulSet' || parent.type === 'ReplicaSet')) {
      return Number(parent.data?.replicas) || 1;
    }
    const getPodBase = (pod: any) => pod.data?.baseName || stripPodHashSuffix(pod.data?.label ?? '') || pod.data?.label;
    const targetBase = getPodBase(selectedNode);
    const podReplicaGroup = nodes.filter(
      (n) => n.type === 'Pod' && n.parentId === parentId && getPodBase(n) === targetBase
    );
    if (podReplicaGroup.length > 0) {
      return podReplicaGroup.reduce((acc: number, pod: any) => acc + (Number(pod.data?.replicas) || 1), 0);
    }
  }
  return data.replicas || (type === 'Pod' ? 1 : 0);
};

/**
 * Determines the target ID for updating replicas,
 * typically the parent controller if it exists.
 */
export const getUpdateReplicasTargetId = (selectedNode: any, nodes: any[]): string => {
  if (selectedNode.type !== 'Pod' || !selectedNode.parentId) {
    return selectedNode.id;
  }
  const parent = nodes.find((n) => n.id === selectedNode.parentId);
  const isController = parent?.type === 'Deployment' || parent?.type === 'StatefulSet' || parent?.type === 'ReplicaSet' || parent?.type === 'PodGroup';
  return isController ? selectedNode.parentId! : selectedNode.id;
};

/**
 * Aggregated state and handlers for the workload configuration panel.
 *
 * @param selectedNode - Workload or Pod node currently being configured.
 * @returns The effective replica count, connected PVC/HPA status details, and an
 * `updateReplicas` handler that writes the new count to the owning controller.
 * @remarks `updateReplicas` is a no-op while an HPA controls the workload, and
 * targets the parent controller instead of the selected Pod when applicable.
 */
export const useWorkloadConfigHandler = (selectedNode: any) => {
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);

  const replicaValue = getReplicaValue(selectedNode, nodes);
  const pvcInfo = checkWorkloadConnectedPvc(selectedNode, nodes, edges, replicaValue);
  const hpaInfo = checkWorkloadHpaStatus(selectedNode, nodes, edges);

  const updateReplicas = (replicas: number) => {
    if (hpaInfo.isControlled) return;
    const targetId = getUpdateReplicasTargetId(selectedNode, nodes);
    updateNodeData(targetId, { replicas });
  };

  return {
    replicaValue,
    updateReplicas,
    pvcInfo,
    hpaInfo,
  };
};

import { Node, Edge } from '@xyflow/react';
import { analyzePvcWorkloadConnections } from './pvcWorkloadAnalysis';
import type { PvcWorkloadAnalysis } from './pvcAnalysisTypes';

/**
 * Generates descriptive error message for PVC validation conflicts.
 */
export const getPvcValidationErrorMsg = (
  pvcNode: Node,
  analysis: PvcWorkloadAnalysis
): string | undefined => {
  const pvcLabel = pvcNode.data?.label || pvcNode.id;
  const accessMode = pvcNode.data?.accessMode || 'ReadWriteOnce';

  if (analysis.namespaceConflict) {
    return `Cross-Namespace Binding Error: PVC "${pvcLabel}" in namespace "${analysis.namespaceConflict.pvcNs}" cannot be claimed by workload "${analysis.namespaceConflict.workloadLabel}" in namespace "${analysis.namespaceConflict.workloadNs}"`;
  }

  if (analysis.templateConflict) {
    return `Volume Claim Template Conflict: PVC "${pvcLabel}" is claimed as a StatefulSet volumeClaimTemplate by "${analysis.templateConflict.statefulSetLabel}" and cannot be shared with "${analysis.templateConflict.otherWorkloadLabel}"`;
  }

  if (accessMode === 'ReadWriteOncePod') {
    if (analysis.totalReplicas > 1) {
      return `Multi-Attach Error: Volume "${pvcLabel}" (ReadWriteOncePod) can only be mounted by a single pod`;
    }
    return undefined;
  }

  if (accessMode === 'ReadWriteOnce') {
    if (analysis.workerNodeConflict && analysis.workerNodeConflict.workerNodes.length > 1) {
      const workerList = analysis.workerNodeConflict.workerNodes.join(', ');
      return `Multi-Attach Error: Volume "${pvcLabel}" (ReadWriteOnce) cannot be mounted on multiple worker nodes (${workerList}) simultaneously`;
    }
  }

  return undefined;
};

/**
 * Calculates total connected workload replicas for a given PVC node.
 */
export const calculatePvcConnectedReplicas = (
  pvcNodeId: string,
  nodes: Node[],
  edges: Edge[]
): number => {
  const pvcNode = nodes.find((node) => node.id === pvcNodeId);
  if (!pvcNode) return 0;
  const analysis = analyzePvcWorkloadConnections(pvcNode, nodes, edges);
  return analysis.totalReplicas;
};

/**
 * Determines target PVC status based on multi-attach / namespace conflicts and replica count.
 */
export const determinePvcTargetStatus = (
  isConflict: boolean,
  connectedReplicas: number
): 'Multi-Attach Error' | 'Bound' | 'Pending' => {
  if (isConflict) return 'Multi-Attach Error';
  if (connectedReplicas > 0) return 'Bound';
  return 'Pending';
};

/**
 * Evaluates real-time PVC status based on connected workload replicas and PVC accessMode.
 */
export const evaluatePvcRealtimeStatus = (
  pvcNode: Node,
  nodes: Node[],
  edges: Edge[]
): 'Multi-Attach Error' | 'Bound' | 'Pending' => {
  const analysis = analyzePvcWorkloadConnections(pvcNode, nodes, edges);
  const accessMode = pvcNode.data?.accessMode || 'ReadWriteOnce';

  if (analysis.namespaceConflict || analysis.templateConflict) {
    return 'Multi-Attach Error';
  }

  if (accessMode === 'ReadWriteOncePod' && analysis.totalReplicas > 1) {
    return 'Multi-Attach Error';
  }

  if (accessMode === 'ReadWriteOnce') {
    if (analysis.workerNodeConflict) {
      return 'Multi-Attach Error';
    }
  }

  if (analysis.totalReplicas > 0) {
    return 'Bound';
  }

  return (pvcNode.data?.pvcStatus as 'Bound' | 'Pending') || 'Pending';
};

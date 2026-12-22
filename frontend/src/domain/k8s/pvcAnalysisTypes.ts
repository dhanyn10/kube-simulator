import { Node, Edge } from '@xyflow/react';

/**
 * Extracts connected workload node IDs directly connected to the specified PVC node.
 */
export const getConnectedWorkloadIds = (pvcNodeId: string, edges: Edge[]): Set<string> => {
  const connectedWorkloadIds = new Set<string>();
  edges.forEach((e) => {
    if (e.source === pvcNodeId) connectedWorkloadIds.add(e.target);
    if (e.target === pvcNodeId) connectedWorkloadIds.add(e.source);
  });
  return connectedWorkloadIds;
};

/**
 * Finds all child pods belonging to a controller workload node.
 */
export const collectWorkloadChildPods = (workloadNode: Node, allNodes: Node[]): Node[] => {
  return allNodes.filter(
    (n) => n.type === 'Pod' && (n.parentId === workloadNode.id || n.data?.parentId === workloadNode.id)
  );
};

/** Describes a PVC/workload namespace mismatch. */
export interface PvcNamespaceConflict {
  pvcNs: string;
  workloadNs: string;
  workloadLabel: string;
}

/** Describes conflicting volume claim templates between workloads. */
export interface PvcTemplateConflict {
  statefulSetLabel: string;
  otherWorkloadLabel: string;
}

/** Aggregated PVC usage analysis for connected workloads and pods. */
export interface PvcWorkloadAnalysis {
  totalReplicas: number;
  connectedEdges: Edge[];
  connectedPods: Node[];
  distinctWorkerNodes: Set<string>;
  namespaceConflict?: PvcNamespaceConflict;
  workerNodeConflict?: { workerNodes: string[] };
  templateConflict?: PvcTemplateConflict;
}

/**
 * Returns `true` if the given React Flow node represents a StatefulSet workload.
 *
 * @param node - The React Flow node to check.
 * @returns `true` if `node.type` or `node.data.workloadType` is `'StatefulSet'`.
 */
export const isStatefulSetNode = (node: Node): boolean => {
  return node.type === 'StatefulSet' || node.data?.workloadType === 'StatefulSet';
};

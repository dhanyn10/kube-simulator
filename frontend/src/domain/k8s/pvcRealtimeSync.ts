import { Node, Edge } from '@xyflow/react';
import { analyzePvcWorkloadConnections } from './pvcWorkloadAnalysis';
import {
  determinePvcTargetStatus,
  getPvcValidationErrorMsg,
} from './pvcValidation';

/**
 * Updates validation errors on canvas edges connected to a PVC node.
 */
const updatePvcEdges = (
  pvcNode: Node,
  edges: Edge[],
  isConflict: boolean,
  errorMsg?: string
): { edges: Edge[]; changed: boolean } => {
  let edgesChanged = false;

  const updatedEdges = edges.map((edge) => {
    if (edge.source !== pvcNode.id && edge.target !== pvcNode.id) {
      return edge;
    }

    if (isConflict && errorMsg) {
      if (edge.data?.validationError !== errorMsg) {
        edgesChanged = true;
        return { ...edge, data: { ...edge.data, validationError: errorMsg } };
      }
    } else if (
      typeof edge.data?.validationError === 'string' &&
      (edge.data.validationError.includes('Multi-Attach Error') ||
        edge.data.validationError.includes('Cross-Namespace Binding Error') ||
        edge.data.validationError.includes('Volume Claim Template Conflict'))
    ) {
      edgesChanged = true;
      return { ...edge, data: { ...edge.data, validationError: undefined } };
    }
    return edge;
  });

  return { edges: updatedEdges, changed: edgesChanged };
};

/**
 * Synchronizes Pod statuses for all workloads connected to a PVC node.
 */
const updateConnectedPodStatuses = (
  nodes: Node[],
  connectedPods: Node[],
  isConflict: boolean
): { nodes: Node[]; changed: boolean } => {
  if (connectedPods.length === 0) {
    return { nodes, changed: false };
  }

  const podIdSet = new Set(connectedPods.map((pod) => pod.id));
  let nodesChanged = false;

  const updatedNodes = nodes.map((node) => {
    if (node.type === 'Pod' && podIdSet.has(node.id)) {
      if (isConflict) {
        if (node.data?.status !== 'pending') {
          nodesChanged = true;
          return { ...node, data: { ...node.data, status: 'pending' } };
        }
      } else {
        const isConfigured = Boolean(node.data?.image);
        if (isConfigured && node.data?.status === 'pending') {
          nodesChanged = true;
          return { ...node, data: { ...node.data, status: 'ready' } };
        }
      }
    }
    return node;
  });

  return { nodes: updatedNodes, changed: nodesChanged };
};

/**
 * Dedicated function to handle ReadWriteOnce (RWO) and Namespace PVC access mode validation and state synchronization.
 */
export const handlePvcRwoAccessMode = (
  pvcNode: Node,
  nodes: Node[],
  edges: Edge[]
): { nodes: Node[]; edges: Edge[] } => {
  const analysis = analyzePvcWorkloadConnections(pvcNode, nodes, edges);
  const accessMode = pvcNode.data?.accessMode || 'ReadWriteOnce';
  const isRWO = accessMode === 'ReadWriteOnce';
  const isReadWriteOncePod = accessMode === 'ReadWriteOncePod';

  const isConflict = Boolean(
    analysis.namespaceConflict ||
      analysis.templateConflict ||
      (isRWO && Boolean(analysis.workerNodeConflict)) ||
      (isReadWriteOncePod && analysis.totalReplicas > 1)
  );

  let nodesChanged = false;
  let updatedNodes = [...nodes];

  const targetPvcStatus = determinePvcTargetStatus(isConflict, analysis.totalReplicas);
  if (pvcNode.data?.pvcStatus !== targetPvcStatus) {
    nodesChanged = true;
    updatedNodes = updatedNodes.map((node) =>
      node.id === pvcNode.id ? { ...node, data: { ...node.data, pvcStatus: targetPvcStatus } } : node
    );
  }

  const errorMsg = isConflict ? getPvcValidationErrorMsg(pvcNode, analysis) : undefined;
  const { edges: updatedEdges, changed: edgesChanged } = updatePvcEdges(
    pvcNode,
    edges,
    isConflict,
    errorMsg
  );

  const { nodes: syncedNodes, changed: podsChanged } = updateConnectedPodStatuses(
    updatedNodes,
    analysis.connectedPods,
    isConflict
  );

  return {
    nodes: nodesChanged || podsChanged ? syncedNodes : nodes,
    edges: edgesChanged ? updatedEdges : edges,
  };
};

/**
 * Synchronizes PVC statuses and connected edge validation errors in real-time across all PVC nodes on canvas.
 */
export const syncPvcRealtimeState = (
  nodes: Node[],
  edges: Edge[]
): { nodes: Node[]; edges: Edge[] } => {
  const pvcNodes = nodes.filter((node) => node.type === 'PVC');
  if (pvcNodes.length === 0) {
    let edgesChanged = false;
    const cleanedEdges = edges.map((edge) => {
      if (
        typeof edge.data?.validationError === 'string' &&
        (edge.data.validationError.includes('Multi-Attach Error') ||
          edge.data.validationError.includes('Cross-Namespace Binding Error') ||
          edge.data.validationError.includes('Volume Claim Template Conflict'))
      ) {
        edgesChanged = true;
        return { ...edge, data: { ...edge.data, validationError: undefined } };
      }
      return edge;
    });
    return { nodes, edges: edgesChanged ? cleanedEdges : edges };
  }

  let currentNodes = [...nodes];
  let currentEdges = [...edges];

  pvcNodes.forEach((pvcNode) => {
    const updated = handlePvcRwoAccessMode(pvcNode, currentNodes, currentEdges);
    currentNodes = updated.nodes;
    currentEdges = updated.edges;
  });

  return {
    nodes: currentNodes,
    edges: currentEdges,
  };
};

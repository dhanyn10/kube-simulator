import { addEdge } from '@xyflow/react';
import type { Connection, Edge, Node } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { syncPvcRealtimeState } from '@/features/simulation/pvcAnalysis';
import { resolveEdgeHandlesByPosition } from '@/features/canvas/quickConnectHelpers';
import {
  pruneConflictingServiceWorkloadEdges,
  resolveServiceWorkloadAttachment,
} from '@/features/simulation/serviceSelectorResolver';
import { syncRoleRulesFromConnections } from './flowRoleHelpers';
import { updateConnectedNodeState } from './flowConnectionNodeSync';

export const resolveConnectionHandles = (
  connection: Connection,
  sourceNode?: Node,
  targetNode?: Node,
  nodes: Node[] = []
): { sourceHandle?: string | null; targetHandle?: string | null } => {
  if (connection.sourceHandle && connection.targetHandle) {
    return { sourceHandle: connection.sourceHandle, targetHandle: connection.targetHandle };
  }
  const defaultHandles = resolveEdgeHandlesByPosition(sourceNode, targetNode, nodes);
  return {
    sourceHandle: connection.sourceHandle || defaultHandles.sourceHandle,
    targetHandle: connection.targetHandle || defaultHandles.targetHandle,
  };
};

export const applyConnectedNodesSync = (
  state: FlowState,
  newEdge: Edge,
  sourceId: string,
  targetId: string,
  sourceNode?: Node,
  targetNode?: Node
): { nextEdges: Edge[]; nextNodes: Node[] } => {
  let nextEdges = addEdge(newEdge, state.edges);
  let nextNodes = syncRoleRulesFromConnections(state.nodes, nextEdges);
  const nodeMap = new Map(nextNodes.map((n) => [String(n.id), n]));
  const attachment = resolveServiceWorkloadAttachment(newEdge, nodeMap);

  // A Service can only select a single app label. When a workload is attached,
  // rewire the canvas to that label so no drawn edge contradicts the YAML.
  if (attachment) {
    nextEdges = pruneConflictingServiceWorkloadEdges(
      attachment.serviceId,
      attachment.label,
      nodeMap,
      nextEdges
    );
  }

  nextNodes = nextNodes.map((n) =>
    updateConnectedNodeState(n, {
      syncedNodesList: nextNodes,
      edgesList: nextEdges,
      srcId: sourceId,
      tgtId: targetId,
      srcNode: sourceNode,
      tgtNode: targetNode,
    })
  );

  if (attachment) {
    nextNodes = nextNodes.map((n) =>
      String(n.id) === attachment.serviceId
        ? { ...n, data: { ...n.data, selector: attachment.label } }
        : n
    );
  }

  const hasPvc = sourceNode?.type === 'PVC' || targetNode?.type === 'PVC' || nextNodes.some((n) => n.type === 'PVC');
  if (hasPvc) {
    const pvcSynced = syncPvcRealtimeState(nextNodes, nextEdges);
    nextNodes = pvcSynced.nodes;
    nextEdges = pvcSynced.edges;
  }

  return { nextEdges, nextNodes };
};

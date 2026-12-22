import { StateCreator } from 'zustand';
import {
  Connection,
  Edge,
  Node,
  NodeChange,
  EdgeChange,
  applyNodeChanges,
  applyEdgeChanges,
} from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { getConnectionError } from '@/constants/connections';
import { resolveNodeNamespace } from '@/features/workload/namespaceUtils';
import { buildLiveEdgeCreatedCommand } from '@/features/terminal/liveCommands';
import { runLiveCommand } from '@/features/terminal/liveCommandPort';
import { isNodeAccessForbidden } from '@/features/iam/rbacNodeHelpers';
import { syncPvcRealtimeState } from '@/features/simulation/pvcAnalysis';
import {
  resolveEdgeHandlesByPosition,
  findBestCandidateInDirection,
  QuickConnectDirection,
} from '@/features/canvas/quickConnectHelpers';
import {
  pruneConflictingServiceWorkloadEdges,
  resolveServiceWorkloadAttachment,
} from '@/features/simulation/serviceSelectorResolver';
import { computeAutoLayout } from './autoLayout';
import { emitRemovedEdgeCommands, reconcileNodeOnEdgeChange } from './flowEdgeHelpers';
import { syncRoleRulesFromConnections } from './flowRoleHelpers';
import {
  applyWorkloadDimensionOverrides,
  checkHpaPrerequisite,
  filterAllowedNodeChanges,
  getGroupDragExtraChanges,
  rerouteConnectionEndpoints,
  syncNodeDimensionsOnChange,
  syncParentContainersOnDimensionChange,
} from './flowNodeChangeHelpers';
import {
  applyConnectedNodesSync,
  checkPvcTopologyError,
  resolveConnectionHandles,
} from './flowConnectionSyncHelpers';

export type { QuickConnectDirection };
export type { ConnectedNodeSyncContext } from './flowConnectionSyncHelpers';
export {
  shouldApplyTargetServiceSelector,
  syncConnectedSourceNode,
  syncConnectedTargetNode,
  checkPvcTopologyError,
} from './flowConnectionSyncHelpers';
export { syncRoleRulesFromConnections };
/** Layout directions supported by automatic graph layout. */
export type LayoutDirection = 'LR' | 'TB';

/** Core flow state and actions for nodes, edges, and selection. */
export interface FlowSlice {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  onReconnect: (oldEdge: Edge, newConnection: Connection) => void;
  validateEdge: (edge: Edge) => Edge;
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  onQuickConnect: (nodeId: string, direction: QuickConnectDirection) => void;
  autoLayout: (direction?: LayoutDirection) => void;
}

/**
 * Creates the flow slice of the flow store: nodes, edges, and their actions
 * (add/update/delete/cut/copy/paste nodes & edges, layout, connection sync,
 * autoLayout, etc.).
 *
 * @param set - Zustand setter.
 * @param get - Zustand getter.
 * @returns The FlowSlice object (state + actions).
 */
export const createFlowSlice: StateCreator<FlowState, [], [], FlowSlice> = (set, get) => ({
  nodes: [],
  edges: [],
  autoLayout: (direction = 'LR') => {
    const nextNodes = computeAutoLayout(get().nodes, get().edges, direction);
    set({
      nodes: nextNodes,
      lastActionId: `layout-${Date.now()}`,
      lastActionName: 'Auto Layout',
    });
  },
  onNodesChange: (changes: NodeChange[]) => {
    const { nodes, activeIdentity, iamUsers } = get();
    const allowedChanges = filterAllowedNodeChanges(changes, nodes, activeIdentity, iamUsers || []);
    const extraChanges = getGroupDragExtraChanges(allowedChanges, nodes);

    const appliedChanges = applyWorkloadDimensionOverrides(allowedChanges, nodes);

    set((state) => {
      const nextNodes = applyNodeChanges([...appliedChanges, ...extraChanges], state.nodes);
      const dimensionSyncedNodes = syncNodeDimensionsOnChange(allowedChanges, nextNodes);
      const containerSyncedNodes = syncParentContainersOnDimensionChange(allowedChanges, dimensionSyncedNodes, get);
      const syncedNodes = syncRoleRulesFromConnections(containerSyncedNodes, state.edges);
      return { nodes: syncedNodes };
    });
  },
  onEdgesChange: (changes: EdgeChange[]) => {
    const { nodes, edges } = get();
    const removeChanges = changes.filter((c) => c.type === 'remove');
    emitRemovedEdgeCommands(removeChanges, nodes, edges);

    set((state) => {
      let nextEdges = applyEdgeChanges(changes, state.edges);
      let syncedNodes = syncRoleRulesFromConnections(state.nodes, nextEdges);

      const removedEdgeObjects = removeChanges
        .map((c) => ('id' in c ? state.edges.find((e) => e.id === c.id) : undefined))
        .filter((e): e is Edge => Boolean(e));

      syncedNodes = syncedNodes.map((node) =>
        reconcileNodeOnEdgeChange(node, removedEdgeObjects, nextEdges, state.nodes)
      );

      if (syncedNodes.some((n) => n.type === 'PVC')) {
        const pvcSynced = syncPvcRealtimeState(syncedNodes, nextEdges);
        syncedNodes = pvcSynced.nodes;
        nextEdges = pvcSynced.edges;
      }

      const isRemoval = removeChanges.length > 0;
      return {
        edges: nextEdges,
        nodes: syncedNodes,
        ...(isRemoval ? {
          lastActionId: `edge-remove-${Date.now()}`,
          lastActionName: 'Delete Edge',
        } : {}),
      };
    });
  },
  validateEdge: (edge: Edge) => {
    const { nodes, edges } = get();
    const sourceNode = nodes.find((n) => n.id === edge.source);
    const targetNode = nodes.find((n) => n.id === edge.target);
    if (!sourceNode || !targetNode) return edge;

    const sourceNamespace = resolveNodeNamespace(sourceNode, nodes);
    const targetNamespace = resolveNodeNamespace(targetNode, nodes);
    let error = getConnectionError(
      sourceNode.type || '',
      targetNode.type || '',
      sourceNode.data,
      targetNode.data,
      sourceNamespace,
      targetNamespace
    );
    if (!error) {
      error = checkPvcTopologyError(edge, sourceNode, targetNode, nodes, edges);
    }
    return {
      ...edge,
      data: { ...edge.data, validationError: error },
    };
  },
  onConnect: (connection: Connection) => {
    const { nodes, validateEdge, activeIdentity, iamUsers, addLog } = get();
    const initialSourceNode = nodes.find((n) => n.id === connection.source);
    const initialTargetNode = nodes.find((n) => n.id === connection.target);

    if (
      isNodeAccessForbidden(activeIdentity, iamUsers || [], initialSourceNode?.type, initialSourceNode?.data, nodes) ||
      isNodeAccessForbidden(activeIdentity, iamUsers || [], initialTargetNode?.type, initialTargetNode?.data, nodes)
    ) {
      addLog('warn', `[API Server Auth] Connection rejected: User "${activeIdentity}" cannot connect forbidden card(s).`, 'UI');
      return;
    }

    const { sourceId, targetId, sourceNode, targetNode } = rerouteConnectionEndpoints(
      connection.source!,
      connection.target!,
      nodes
    );

    const { sourceHandle, targetHandle } = resolveConnectionHandles(connection, sourceNode, targetNode, nodes);

    if (!checkHpaPrerequisite(sourceNode, targetNode, addLog, get().savedResourceLimits)) {
      return;
    }

    const newEdge = validateEdge({
      ...connection,
      id: `e${sourceId}-${targetId}-${Date.now()}`,
      type: 'custom',
      source: sourceId,
      target: targetId,
      sourceHandle,
      targetHandle,
    } as Edge);

    if (newEdge.data?.validationError) {
      addLog('warn', `[Connection Alert] ${newEdge.data.validationError}`, 'UI');
    }

    let isAdded = false;
    set((state) => {
      if (state.edges.some((e) => e.source === sourceId && e.target === targetId)) return state;

      isAdded = true;
      const { nextEdges, nextNodes } = applyConnectedNodesSync(
        state,
        newEdge,
        sourceId,
        targetId,
        sourceNode,
        targetNode
      );

      return {
        edges: nextEdges,
        nodes: nextNodes,
        lastActionId: `connect-${Date.now()}`,
        lastActionName: 'Connect Nodes',
      };
    });

    if (isAdded) {
      const sLabel = (sourceNode?.data?.label as string) || sourceId;
      const tLabel = (targetNode?.data?.label as string) || targetId;
      runLiveCommand(buildLiveEdgeCreatedCommand(sLabel, tLabel));
    }
  },
  onReconnect: (oldEdge: Edge, newConnection: Connection) => {
    const { validateEdge, nodes } = get();
    const nodeMap = new Map(nodes.map((n) => [String(n.id), n]));

    set((state) => {
      let nextEdges = state.edges.map((e) =>
        e.id === oldEdge.id ? validateEdge({ ...e, ...newConnection }) : e
      );
      let nextNodes = state.nodes;
      const merged = nextEdges.find((e) => e.id === oldEdge.id);

      if (merged) {
        const attachment = resolveServiceWorkloadAttachment(merged, nodeMap);
        if (attachment) {
          nextEdges = pruneConflictingServiceWorkloadEdges(
            attachment.serviceId,
            attachment.label,
            nodeMap,
            nextEdges
          );
          nextNodes = nextNodes.map((n) =>
            String(n.id) === attachment.serviceId
              ? { ...n, data: { ...n.data, selector: attachment.label } }
              : n
          );
        }
      }

      return { edges: nextEdges, nodes: nextNodes };
    });
  },
  setNodes: (nodes: Node[]) => set({ nodes }),
  setEdges: (edges: Edge[]) => {
    set((state) => {
      const syncedNodes = syncRoleRulesFromConnections(state.nodes, edges);
      return { edges, nodes: syncedNodes };
    });
  },
  onQuickConnect: (nodeId: string, direction: QuickConnectDirection) => {
    const { nodes, edges, onConnect } = get();
    const sourceNode = nodes.find((n) => n.id === nodeId);
    if (!sourceNode) return;

    const candidateResult = findBestCandidateInDirection(sourceNode, direction, nodes, edges);
    if (!candidateResult) return;

    const { edgeSource, edgeTarget } = candidateResult;
    const handles = resolveEdgeHandlesByPosition(edgeSource, edgeTarget, nodes);

    if (
      edgeSource.type === 'Internet' &&
      edgeTarget.type === 'Service' &&
      (!edgeTarget.data?.serviceType || edgeTarget.data.serviceType === 'ClusterIP')
    ) {
      set((state) => ({
        nodes: state.nodes.map((n) =>
          n.id === edgeTarget.id
            ? { ...n, data: { ...n.data, serviceType: 'LoadBalancer' } }
            : n
        ),
      }));
    }

    onConnect({
      source: edgeSource.id,
      target: edgeTarget.id,
      sourceHandle: handles.sourceHandle,
      targetHandle: handles.targetHandle,
    });
    set({
      lastActionId: `connect-${Date.now()}`,
      lastActionName: 'Connect Nodes',
    });
  },
});

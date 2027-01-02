import { type MouseEvent } from 'react';
import { Node, Edge } from '@xyflow/react';
import { K8sResourceType, K8sNodeData } from '@/types';
import type { FlowState } from '@/store/types';
import {
  getAbsPos,
  resolveGlobalCollisions,
  fitWorkloadCardToPods,
} from '@/features/canvas/helpers';
import {
  getInitialData,
  sanitizeResourceLimits,
  applyAutoImageLogic,
  syncWorkloadMetadata,
  ensureUniqueResourceName,
} from './nodeUtils';
import { syncPvcRealtimeState } from '@/domain/k8s/pvcAnalysis';
import { alignAllNodesToGrid as alignAllNodesToGridHelper } from '@/features/nodes/canvasAlignmentHelpers';
import {
  buildLiveNodeCreatedCommand,
  buildLiveNodeDeletedCommand,
} from '@/features/terminal/liveCommands';
import { runLiveCommand } from '@/features/terminal/liveCommandPort';
import { isNodeAccessForbidden } from '@/features/iam/rbacNodeHelpers';
import {
  WORKLOAD_CONTROLLERS,
  processNodeDeletion,
  syncUpdatedNode,
} from './nodeUpdateSyncHelpers';
import {
  invalidateTargetReferences,
  reconcileRenamedTargetReferences,
  syncEdgesFromFormSelection,
} from './nodeFormEdgeSyncHelpers';
import {
  buildNodesAfterAddition,
  computeNodeDimensions,
  getCanvasCenterPosition,
  getInitialCardSize,
  getNextTopZIndex,
} from './nodeGeometryHelpers';
import {
  applyUniqueLabelSanitization,
  emitLiveUpdateLogs,
  propagateWorkloadPortToServices,
  propagateServicePortToIngresses,
  sanitizeAndUpdateServiceSelector,
} from './nodeUpdateHelpers';

/**
 * Adds a new Kubernetes resource node to the canvas at target coordinates or initial random position.
 */
const addNodeImpl = (set: (state: Partial<FlowState>) => void, get: () => FlowState) => (type: K8sResourceType, position?: { x: number, y: number }, parentId?: string) => {
  let targetParentId = parentId;
  const currentNodes = get().nodes;

  if (type === 'Role' && !targetParentId) {
    const nsNode = currentNodes.find((n) => n.type === 'Namespace');
    if (nsNode) {
      targetParentId = nsNode.id;
    } else {
      get().addLog('warn', '[Canvas Action] Cannot add Role without a Namespace! Please create or drag Role into a Namespace card.', 'UI');
      return;
    }
  }

  const id = `${type.toLowerCase()}-${crypto.randomUUID().split('-')[0]}`;
  const initialData = getInitialData(type, id, get);
  const uniqueLabel = ensureUniqueResourceName(initialData.label, type, targetParentId, currentNodes);
  initialData.label = uniqueLabel;
  if (type === 'Pod' || WORKLOAD_CONTROLLERS.has(type)) {
    initialData.baseName = uniqueLabel;
  }

  const cardSize = getInitialCardSize(type, initialData);
  const finalPos = position || getCanvasCenterPosition(cardSize);
  const topZIndex = position ? undefined : getNextTopZIndex(currentNodes);

  const isContainer = type === 'Namespace' || type === 'Deployment' || type === 'StatefulSet';

  const newNode: Node = {
    id, type, position: finalPos, parentId: targetParentId,
    extent: targetParentId ? 'parent' : undefined,
    data: initialData,
    width: cardSize.width,
    height: cardSize.height,
    measured: { width: cardSize.width, height: cardSize.height },
    zIndex: topZIndex,
    style: isContainer
      ? { width: cardSize.width, height: cardSize.height }
      : { width: cardSize.width, minHeight: cardSize.height }
  };

  const collisionResolvedNodes = buildNodesAfterAddition(newNode, currentNodes, position, get);

  const x1 = Math.round(finalPos.x);
  const y1 = Math.round(finalPos.y);
  const nodeWidth = Math.round(newNode.width || 150);
  const nodeHeight = Math.round(newNode.height || 100);
  const x2 = x1 + nodeWidth;
  const y2 = y1 + nodeHeight;
  const logMsg = `[Canvas Action] Placed card '${type}' (${id}) at coordinates (x1:${x1}, y1:${y1}, x2:${x2}, y2:${y2}), size: ${nodeWidth}x${nodeHeight}px [Top-Left: (${x1}, ${y1}), Bottom-Right: (${x2}, ${y2})]`;
  get().addLog('info', logMsg, 'UI');

  set({ nodes: collisionResolvedNodes, lastActionId: `add-${Date.now()}`, lastActionName: `Add ${type}` });

  // Auto-emit kubectl live command for newly created node
  runLiveCommand(buildLiveNodeCreatedCommand(type, (newNode.data?.label as string) || id));
};

/**
 * Removes specified nodes and their associated edge connections from the store.
 */
const deleteNodesImpl = (set: (state: Partial<FlowState>) => void, get: () => FlowState) => (nodesToDelete: Node[]) => {
  const { nodes, edges } = get();
  const deleteIds = new Set(nodesToDelete.map(n => n.id));

  nodesToDelete.forEach(n => {
    const pos = getAbsPos(n.id, nodes);
    const x1 = Math.round(pos.x);
    const y1 = Math.round(pos.y);
    const nodeWidth = Math.round(n.width || n.measured?.width || 150);
    const nodeHeight = Math.round(n.height || n.measured?.height || 100);
    const x2 = x1 + nodeWidth;
    const y2 = y1 + nodeHeight;
    const label = String(n.data?.label || n.id);
    const logMsg = `[Canvas Action] Deleted card '${label}' (${n.type}) from coordinates (x1:${x1}, y1:${y1}, x2:${x2}, y2:${y2}), size: ${nodeWidth}x${nodeHeight}px`;
    get().addLog('info', logMsg, 'UI');

    // Auto-emit kubectl live delete command
    runLiveCommand(buildLiveNodeDeletedCommand(n.type || 'Node', label));
  });

  let nextNodes = nodes.filter((n: Node) => !deleteIds.has(n.id));
  nodesToDelete.forEach(node => {
    nextNodes = processNodeDeletion(node, nextNodes, get);
    if (['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet', 'Service', 'Ingress'].includes(node.type || '')) {
      const oldLabel = (node.data?.label as string) || (node.data?.baseName as string) || node.id;
      nextNodes = invalidateTargetReferences(oldLabel, nextNodes);
    }
  });

  const remainingEdges = edges.filter((e: Edge) => !deleteIds.has(e.source) && !deleteIds.has(e.target));
  const { nodes: syncedNodes, edges: syncedEdges } = syncPvcRealtimeState(nextNodes, remainingEdges);

  set({
    nodes: syncedNodes,
    edges: syncedEdges,
    lastActionId: `delete-${Date.now()}`, lastActionName: 'Delete Elements'
  });
};

/**
 * Updates data properties for a specific canvas node and emits live terminal command logs.
 */
const updateNodeDataImpl = (set: (state: Partial<FlowState>) => void, get: () => FlowState) => (nodeId: string, newData: Partial<K8sNodeData>) => {
  const { nodes } = get();
  const target = nodes.find((n: Node) => n.id === nodeId);
  if (!target) return;

  const targetData = target.data as K8sNodeData;

  const hasChanges = Object.entries(newData).some(([key, value]) => (targetData as any)[key] !== value);
  if (!hasChanges) return;

  const prevReplicas = targetData.replicas;
  const prevImage = targetData.image;
  const prevLabel = (targetData.label as string) || (targetData.baseName as string);

  let sanitizedData = sanitizeResourceLimits(newData);
  sanitizedData = applyAutoImageLogic(targetData, sanitizedData);
  if (newData.image) {
    sanitizedData.isAutoImage = false;
  }
  sanitizedData = applyUniqueLabelSanitization(target, targetData, newData, sanitizedData, nodes);

  let updatedData: K8sNodeData = { ...targetData, ...sanitizedData };
  updatedData = sanitizeAndUpdateServiceSelector(target, newData, updatedData, nodes);
  updatedData = { ...updatedData, ...syncWorkloadMetadata(target.type || '', updatedData) } as K8sNodeData;

  const dimProps = computeNodeDimensions(target, updatedData);

  const updatedType = (newData.workloadType && (target.type === 'Deployment' || target.type === 'StatefulSet'))
    ? (newData.workloadType as K8sResourceType)
    : target.type;

  const updatedNode: Node = {
    ...target,
    type: updatedType,
    data: updatedData,
    ...dimProps
  };

  let nextNodes = syncUpdatedNode(nodeId, updatedNode, updatedData, target, newData, nodes, get);

  // Switching workload layout reflows its Pods, so the card hugs them again.
  if (newData.podLayoutMode !== undefined) {
    nextNodes = fitWorkloadCardToPods(nextNodes, nodeId, true);
  }

  const newLabel = (updatedData.label as string) || (updatedData.baseName as string);
  if (
    ['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet', 'Service', 'Ingress'].includes(target.type || '') &&
    newData.label !== undefined &&
    prevLabel &&
    newLabel !== prevLabel
  ) {
    nextNodes = reconcileRenamedTargetReferences(prevLabel, newLabel, nodeId, nextNodes, get().edges);
  }

  nextNodes = propagateWorkloadPortToServices(target, newData, updatedData, nextNodes, get().edges);
  nextNodes = propagateServicePortToIngresses(target, targetData, newData, updatedData, nextNodes, get().edges);

  const currentTargetNode = nextNodes.find((n) => n.id === nodeId) || updatedNode;
  const nextEdges = syncEdgesFromFormSelection(currentTargetNode, newData, nextNodes, get().edges);
  const { nodes: syncedNodes, edges: syncedEdges } = syncPvcRealtimeState(nextNodes, nextEdges);

  const collisionResolvedNodes = resolveGlobalCollisions(syncedNodes, nodeId);
  set({
    nodes: collisionResolvedNodes,
    edges: syncedEdges,
    lastActionId: `update-${Date.now()}`,
    lastActionName: 'Update Node Data'
  });

  emitLiveUpdateLogs(target, targetData, newData, prevReplicas, prevImage);
};

// -- MAIN EXPORT --

/**
 * Higher-order store slice factory providing node CRUD, selection, grouping, and click actions.
 *
 * @param set Zustand state setter
 * @param get Zustand state getter
 * @returns Object containing all node slice actions
 */
export const nodeActions = (set: (state: Partial<FlowState>) => void, get: () => FlowState) => ({
  addNode: addNodeImpl(set, get),
  deleteNodes: deleteNodesImpl(set, get),
  updateNodeData: updateNodeDataImpl(set, get),
  onNodeClick: (_event: MouseEvent, node: Node) => {
    const store = get();
    const isForbidden = isNodeAccessForbidden(store.activeIdentity, store.iamUsers || [], node.type, node.data, store.nodes);
    if (isForbidden) {
      store.addLog(
        'warn',
        `[API Server Auth] Access forbidden for user "${store.activeIdentity}" on card "${(node.data?.label as string) || node.id}" (${node.type})`,
        'UI'
      );
      return;
    }
    set({
      activeDeploymentId: (node.type === 'Deployment' || node.type === 'StatefulSet') ? node.id : null,
      configuringNodeId: node.id,
      configuringEdgeId: null
    });
  },
  onPaneClick: () => set({ activeDeploymentId: null, configuringNodeId: null, configuringEdgeId: null }),
  groupNodes: (ids: string[]) => set({
    nodes: get().nodes.map((n: Node) => ids.includes(n.id) ? { ...n, data: { ...n.data, groupId: `group-${crypto.randomUUID().split('-')[0]}` } } : n),
    lastActionId: `group-${Date.now()}`, lastActionName: 'Group Elements'
  }),
  alignAllNodesToGrid: (gridGap?: number) => {
    const store = get();
    const effectiveGap = gridGap ?? store.canvasGridSize ?? 24;
    const alignedNodes = alignAllNodesToGridHelper(store.nodes, effectiveGap);
    set({
      nodes: alignedNodes,
      lastActionId: `align-grid-${Date.now()}`,
      lastActionName: 'Align to Grid',
    });
    store.addActivityLog?.(`Aligned all nodes to canvas grid (${effectiveGap}px)`);
  },
  ungroupNodes: (ids: string[]) => set({
    nodes: get().nodes.map((n: Node) => ids.includes(n.id) ? { ...n, data: { ...n.data, groupId: undefined } } : n),
    lastActionId: `ungroup-${Date.now()}`, lastActionName: 'Ungroup Elements'
  }),
});

import { Node } from '@xyflow/react';
import { getAbsPos, sortNodes } from '@/features/canvas/helpers';
import type { FlowState } from '@/store/types';
import { isNodeAccessForbidden } from '@/features/iam/rbacNodeHelpers';
import { calculateAlignmentGuides } from './canvasAlignmentHelpers';
import { syncPvcRealtimeState } from '@/domain/k8s/pvcAnalysis';
import { findHoveredContainer, updateHoveredContainers } from './nodeDragContainerHelpers';
import { reconcileDroppedNode } from './nodeDragReconcileHelpers';

/**
 * Higher-order store handler managing node drag events on the canvas (drag start, drag movement, drag stop).
 *
 * @param set Zustand store state setter
 * @param get Zustand store state getter
 * @returns Object containing React Flow node drag event handlers
 */
export const dragHandlers = (set: any, get: () => FlowState) => ({
  /**
   * Triggered when a node drag interaction begins. Enforces RBAC permissions and tracks active deployment.
   */
  onNodeDragStart: (_event: any, node: Node) => {
    const store = get();
    if (isNodeAccessForbidden(store.activeIdentity, store.iamUsers || [], node.type, node.data, store.nodes)) {
      return;
    }
    set({ draggedNodeId: node.id });
    if (node.type === 'Deployment' || node.type === 'StatefulSet') {
      get().setActiveDeploymentId(node.id);
    } else {
      get().setActiveDeploymentId(null);
    }

    if (node.parentId) {
      set((state: FlowState) => ({
        nodes: state.nodes.map((candidateNode: Node) => candidateNode.id === node.id ? { ...candidateNode, extent: undefined } : candidateNode)
      }));
    }
  },

  /**
   * Triggered during active node dragging. Detects container hover and detachment states.
   */
  onNodeDrag: (_event: any, node: Node) => {
    const store = get();
    if (isNodeAccessForbidden(store.activeIdentity, store.iamUsers || [], node.type, node.data, store.nodes)) {
      return;
    }
    const { nodes, hoveredDeploymentId, detachingDeploymentId } = store;
    const nodeMap = new Map<string, Node>(nodes.map((node) => [node.id, node]));

    const nodeAbs = getAbsPos(node.id, nodes, node, nodeMap);
    const { hoveredId, detachingId } = findHoveredContainer(node, nodeAbs, nodes, nodeMap);
    const guides = calculateAlignmentGuides(node, nodes, 8, store.canvasGridSize);

    const hasContainerStateChanged =
      hoveredId !== hoveredDeploymentId || detachingId !== detachingDeploymentId;

    const nextNodes = hasContainerStateChanged
      ? updateHoveredContainers(nodes, hoveredId, detachingId)
      : nodes;

    set({
      draggedNodeId: node.id,
      hoveredDeploymentId: hoveredId,
      detachingDeploymentId: detachingId,
      ...(hasContainerStateChanged ? { nodes: nextNodes } : {}),
      alignmentGuideLines: {
        horizontal: guides.horizontal,
        vertical: guides.vertical,
        snapX: guides.snapX,
        snapY: guides.snapY,
      },
    });
  },

  /**
   * Triggered when a node drag stops. Resolves collisions, updates parenting, and logs action coordinates.
   */
  onNodeDragStop: (_event: any, node: Node) => {
    const store = get();
    if (isNodeAccessForbidden(store.activeIdentity, store.iamUsers || [], node.type, node.data, store.nodes)) {
      return;
    }
    const { detachingDeploymentId, hoveredDeploymentId, alignmentGuideLines } = store;

    set((state: FlowState) => {
      let snappedNode = { ...node };
      if (alignmentGuideLines?.snapX !== undefined) {
        snappedNode.position = { ...snappedNode.position, x: alignmentGuideLines.snapX };
      }
      if (alignmentGuideLines?.snapY !== undefined) {
        snappedNode.position = { ...snappedNode.position, y: alignmentGuideLines.snapY };
      }

      const { nextNodes, finalNode } = reconcileDroppedNode(
        node,
        snappedNode,
        state.nodes,
        hoveredDeploymentId,
        detachingDeploymentId,
        get
      );

      const { nodes: syncedNodes, edges: syncedEdges } = syncPvcRealtimeState(nextNodes, state.edges);

      const pos = getAbsPos(node.id, syncedNodes, finalNode);
      const x1 = Math.round(pos.x);
      const y1 = Math.round(pos.y);
      const nodeWidth = Math.round(finalNode.width || finalNode.measured?.width || 150);
      const nodeHeight = Math.round(finalNode.height || finalNode.measured?.height || 100);
      const x2 = x1 + nodeWidth;
      const y2 = y1 + nodeHeight;
      const label = finalNode.data?.label || finalNode.id;
      const logMsg = `[Canvas Action] Moved card '${label}' (${finalNode.type}) to coordinates (x1:${x1}, y1:${y1}, x2:${x2}, y2:${y2}), size: ${nodeWidth}x${nodeHeight}px [Top-Left: (${x1}, ${y1}), Bottom-Right: (${x2}, ${y2})]`;
      get().addLog('info', logMsg, 'UI');

      return {
        draggedNodeId: null,
        hoveredDeploymentId: null,
        detachingDeploymentId: null,
        alignmentGuideLines: null,
        nodes: sortNodes(syncedNodes.map((node) => ({ ...node, data: { ...node.data, isHovered: false, isDetaching: false } }))),
        edges: syncedEdges,
        lastActionId: `drag-${Date.now()}`,
        lastActionName: 'Move Element'
      };
    });
  },
});

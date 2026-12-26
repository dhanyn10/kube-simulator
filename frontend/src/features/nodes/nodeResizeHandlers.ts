import { Node } from '@xyflow/react';
import {
  layoutPodsInDeployment,
  fitWorkloadCardToPods,
  getAbsPos,
} from '@/features/canvas/helpers';
import { getPodMinimumSize } from '@/features/canvas/podSizing';
import {
  WORKLOAD_POD_CONTAINERS,
  getContainerBounds,
  getContainerChildren,
  getContainerFloorSize,
  getPodLayoutMode,
} from '@/features/canvas/deploymentYogaLayout';
import { isChildPodOf } from '@/store/nodeHelpers';
import type { FlowState } from '@/store/types';
import type { K8sNodeData } from '@/types';

/**
 * Gets the minimum allowed dimensions for a node during user resize interactions.
 *
 * @param node Target canvas node
 * @returns Object containing minimum `width` and `height` numbers
 */
const getMinNodeSize = (node: Node) => {
  if (node.type === 'Pod') return getPodMinimumSize(node.data);
  return { width: node.width || 0, height: node.height || 0 };
};

/**
 * Calculates the total minimum bounding box required to fit all child pods within a container.
 *
 * @param pods Array of child pod nodes
 * @returns Object containing minimum required `width` and `height` numbers
 */
const calculateMinContainerBounds = (pods: Node[]) => getContainerBounds(pods);

/**
 * Calculates the live resize floor for a pod-hosting workload card.
 * Grid layouts can reflow, so their width floor is based on one column.
 */
const calculateContainerFloorSize = (pods: Node[], node: Node) => {
  const nodeData = (node.data as unknown as K8sNodeData) || ({} as K8sNodeData);
  return getContainerFloorSize(pods, nodeData, getPodLayoutMode(nodeData));
};

/**
 * Updates a container node's dimensions to ensure it expands sufficiently to fit child nodes.
 *
 * @param nodes Array of canvas nodes
 * @param containerId Container node ID
 * @param bounds Required inner dimensions bounding box
 * @returns Updated array of canvas nodes
 */
const syncContainerSizeToBounds = (nodes: Node[], containerId: string, bounds: { width: number, height: number }) => {
  return nodes.map((node) => {
    if (node.id !== containerId) return node;
    const finalWidth = Math.max(node.width || 0, bounds.width);
    const finalHeight = Math.max(node.height || 0, bounds.height);
    return {
      ...node,
      width: finalWidth,
      height: finalHeight,
      measured: { width: finalWidth, height: finalHeight },
      style: { ...node.style, width: finalWidth, height: finalHeight },
    };
  });
};

/**
 * Handles layout recalculation and sibling pod size synchronization when a pod is resized.
 *
 * @param nodes Array of canvas nodes
 * @param resizedNode Pod node being resized
 * @returns Reconciled array of canvas nodes
 */
const applyPodResize = (nodes: Node[], resizedNode: Node) => {
  const parentId = resizedNode.parentId ?? (resizedNode.data as any)?.parentId;
  if (!parentId) return nodes;

  const parentDeployment = nodes.find((node) => node.id === parentId);
  if (!parentDeployment) return nodes;

  const minHeight = Number((resizedNode.style as any)?.minHeight);
  
  // 1. Sync all sibling pods to the same size
  let nextNodes = nodes.map((node) => {
    if (!isChildPodOf(node, String(parentId))) return node;
    return {
      ...node,
      width: resizedNode.width,
      height: undefined,
      style: { ...node.style, width: resizedNode.width, minHeight },
      measured: undefined,
      data: { ...node.data, isManuallyResized: true }
    };
  });

  // 2. Re-layout pods in the deployment
  const siblingPods = nextNodes.filter((node) => isChildPodOf(node, String(parentId)));
  const laidOut = layoutPodsInDeployment(parentDeployment, siblingPods);
  nextNodes = nextNodes.map((node) => laidOut.find((pod) => pod.id === node.id) || node);

  // 3. Sync deployment size to fit the new layout
  return syncContainerSizeToBounds(nextNodes, parentId, calculateMinContainerBounds(laidOut));
};

/**
 * Handles layout recalculation for child pods when a container deployment is resized.
 *
 * Pod widths are never changed; only their layout is recalculated. Grid cards stretch
 * freely while dragging and snap to their Pod columns on release.
 *
 * @param nodes Array of canvas nodes
 * @param resizedNode Deployment container node being resized
 * @returns Reconciled array of canvas nodes
 */
const applyWorkloadResize = (nodes: Node[], resizedNode: Node) => {
  const laidOut = layoutPodsInDeployment(resizedNode, getContainerChildren(nodes, resizedNode.id));
  const nextNodes = nodes.map((node) => node.id === resizedNode.id
    ? resizedNode
    : laidOut.find((pod) => pod.id === node.id) || node
  );

  return syncContainerSizeToBounds(
    nextNodes,
    resizedNode.id,
    calculateMinContainerBounds(laidOut)
  );
};

/**
 * Higher-order store handler managing card resize interactions (`onNodeResize` and `onNodeResizeStop`).
 *
 * @param set Zustand store state setter
 * @param get Zustand store state getter
 * @returns Object containing React Flow node resize event handlers
 */
export const resizeHandlers = (set: any, get?: () => FlowState) => {
  return {
    /**
     * Triggered continuously as a node card handle is dragged to resize.
     * Workload cards stretch freely while the pointer is held down.
     */
    onNodeResize: (_event: any, node: Node) => {
      set((state: FlowState) => {
        const currentNode = state.nodes.find((candidateNode: Node) => candidateNode.id === node.id);
        if (!currentNode) return state;

        // A container may shrink down to its children, but never past their right padding.
        const childPods = getContainerChildren(state.nodes, node.id);
        const minSize = childPods.length > 0
          ? calculateContainerFloorSize(childPods, currentNode)
          : getMinNodeSize(currentNode);
        const nextWidth = Math.max(node.width || 0, minSize.width);
        const nextHeight = Math.max(node.height || 0, minSize.height);

        // Apply initial resize to the target node
        let nextNodes = state.nodes.map((candidateNode: Node) => candidateNode.id === node.id ? {
            ...candidateNode,
            width: nextWidth,
            height: candidateNode.type === 'Pod' ? undefined : nextHeight,
            style: candidateNode.type === 'Pod' ? { ...candidateNode.style, width: nextWidth, minHeight: nextHeight } : { width: nextWidth, height: nextHeight },
            measured: candidateNode.type === 'Pod' ? undefined : { width: nextWidth, height: nextHeight },
            data: { ...candidateNode.data, isManuallyResized: true }
        } : candidateNode);

        const resized = nextNodes.find((candidateNode) => candidateNode.id === node.id)!;

        if (resized.type === 'Pod') {
          nextNodes = applyPodResize(nextNodes, resized);
        } else if (resized.type && WORKLOAD_POD_CONTAINERS.has(resized.type)) {
          nextNodes = applyWorkloadResize(nextNodes, resized);
        }

        return { nodes: nextNodes };
      });
    },

    /**
     * Triggered when a card resize drag ends. Grid cards snap to the exact width
     * taken by their Pod columns (padding + Pod widths + gaps), so a drag that adds
     * no new column releases the rubber band back to the previous column width.
     */
    onNodeResizeStop: (_event: any, node: Node) => {
      if (get && node) {
        const currentNodes = get().nodes;
        const nodes = fitWorkloadCardToPods(currentNodes, node.id, true);
        if (nodes !== currentNodes) {
          set({ nodes });
        }

        const currentNode = nodes.find((candidateNode: Node) => candidateNode.id === node.id) || node;
        const pos = getAbsPos(currentNode.id, nodes, currentNode);
        const x1 = Math.round(pos.x);
        const y1 = Math.round(pos.y);
        const nodeWidth = Math.round(currentNode.width || currentNode.measured?.width || 150);
        const nodeHeight = Math.round(currentNode.height || currentNode.measured?.height || 100);
        const x2 = x1 + nodeWidth;
        const y2 = y1 + nodeHeight;
        const label = currentNode.data?.label || currentNode.id;
        const logMsg = `[Canvas Action] Resized card '${label}' (${currentNode.type}) to size: ${nodeWidth}x${nodeHeight}px at coordinates (x1:${x1}, y1:${y1}, x2:${x2}, y2:${y2}) [Top-Left: (${x1}, ${y1}), Bottom-Right: (${x2}, ${y2})]`;
        get().addLog('info', logMsg, 'UI');
      }
      set({
        lastActionId: `resize-${Date.now()}`,
        lastActionName: 'Resize Element'
      });
    },
  };
};

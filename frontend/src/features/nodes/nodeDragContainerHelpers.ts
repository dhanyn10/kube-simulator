import { Node } from '@xyflow/react';
import {
  getAbsPos,
  isAllowed,
  getNodeData,
} from '@/features/canvas/helpers';
import { syncDeployment, syncContainerSize } from '@/store/nodeHelpers';
import type { FlowState } from '@/store/types';
import { calculateOverlap, handlePodMoveToDeployment, handleGenericContainerMove } from './nodeDragUtils';

/**
 * Determines the interaction relationship between a dragging node and a target container.
 *
 * @param node Dragging node
 * @param container Potential container node
 * @param intersects True if bounding boxes intersect
 * @param overlapPercentage Calculated overlap area percentage
 * @returns Status string ('detaching' | 'hovering') or null
 */
const getRelationshipStatus = (node: Node, container: Node, intersects: boolean, overlapPercentage: number) => {
  if (node.parentId === container.id) {
    return overlapPercentage < 20 ? 'detaching' : 'hovering';
  }
  if (intersects && isAllowed(container.type || '', node.type || '', node.data as Record<string, any>)) {
    return 'hovering';
  }
  return null;
};

/**
 * Finds the container node that the dragging node is hovering over or detaching from.
 *
 * @param node Dragging node
 * @param nodeAbs Absolute top-left position of the dragging node
 * @param nodes Array of all canvas nodes
 * @returns Object containing `hoveredId` and `detachingId`
 */
export const findHoveredContainer = (
  node: Node,
  nodeAbs: { x: number, y: number },
  nodes: Node[],
  nodeMap?: Map<string, Node>
) => {
  const containers = nodes.filter((node) => node.type === 'Deployment' || node.type === 'StatefulSet' || node.type === 'ReplicaSet' || node.type === 'Namespace')
    .sort((firstNode, secondNode) => ((firstNode.width || 320) * (firstNode.height || 160)) - ((secondNode.width || 320) * (secondNode.height || 160)));

  let hoveredId: string | null = null;
  let detachingId: string | null = null;

  for (const container of containers) {
    if (container.id === node.id) continue;

    const { intersects, overlapPercentage } = calculateOverlap(node, nodeAbs, container, nodes, nodeMap);
    const status = getRelationshipStatus(node, container, intersects, overlapPercentage);

    if (status === 'detaching') {
      detachingId = container.id;
    } else if (status === 'hovering' && !hoveredId) {
      hoveredId = container.id;
    }
  }
  return { hoveredId, detachingId };
};

/**
 * Updates hovered and detaching container states on canvas nodes, preserving referential equality
 * for nodes whose container state did not change.
 */
export const updateHoveredContainers = (nodes: Node[], hoveredId: string | null, detachingId: string | null): Node[] => {
  return nodes.map((node: Node) => {
    if (node.type === 'Deployment' || node.type === 'StatefulSet' || node.type === 'Namespace') {
      const isHovered = node.id === hoveredId;
      const isDetaching = node.id === detachingId;
      if (node.data?.isHovered === isHovered && node.data?.isDetaching === isDetaching) {
        return node;
      }
      return { ...node, data: { ...node.data, isHovered, isDetaching } };
    }
    return node;
  });
};

/**
 * Applies new parent container assignment when dropping a node into a target container.
 *
 * @param node Node being dropped
 * @param nextNodes Canvas nodes array
 * @param hoveredId Target container node ID
 * @param absPos Absolute coordinates of the dropped node
 * @param get Store state getter
 * @param finalNode Final node object reference
 * @returns Updated array of canvas nodes
 */
const applyNewParent = (node: Node, nextNodes: Node[], hoveredId: string, absPos: { x: number, y: number }, get: () => FlowState, finalNode: Node) => {
  const target = nextNodes.find((targetNode) => targetNode.id === hoveredId);
  if (!target || !isAllowed(target.type || '', node.type || '', node.data as Record<string, any>)) {
    return nextNodes.map((existingNode) => existingNode.id === node.id ? { ...existingNode, parentId: undefined, position: absPos, extent: undefined } : existingNode);
  }
  return (target.type === 'Deployment' || target.type === 'StatefulSet') && node.type === 'Pod'
    ? handlePodMoveToDeployment(hoveredId, target, node, nextNodes, node.parentId, get, finalNode)
    : handleGenericContainerMove(hoveredId, node, nextNodes, node.parentId, absPos, get);
};

/**
 * Applies container detachment logic when dragging a node outside its current parent container.
 *
 * @param node Detaching node
 * @param nextNodes Canvas nodes array
 * @param oldParentId Previous parent container ID
 * @param absPos Absolute coordinates of the node
 * @param get Store state getter
 * @returns Updated array of canvas nodes
 */
const applyDetachment = (node: Node, nextNodes: Node[], oldParentId: string, absPos: { x: number, y: number }, get: () => FlowState) => {
  const parent = nextNodes.find((parentNode) => parentNode.id === oldParentId);
  if ((parent?.type === 'Deployment' || parent?.type === 'StatefulSet' || parent?.type === 'ReplicaSet') && node.type === 'Pod') {
    const movingReplicas = getNodeData(node).replicas || 1;
    const { updatedDeployment, laidOut } = syncDeployment(parent, nextNodes, -movingReplicas, get);
    const filtered = nextNodes.filter((existingNode) => (existingNode.parentId !== oldParentId || existingNode.type !== 'Pod') && existingNode.id !== node.id);
    return [
      ...filtered.map((existingNode) => existingNode.id === oldParentId ? updatedDeployment : existingNode),
      ...laidOut,
      { ...node, parentId: undefined, position: absPos, extent: undefined }
    ];
  }
  if (node.type === 'Role' && parent?.type === 'Namespace') {
    get().addLog('warn', '[Canvas Action] Cannot detach Role outside of a Namespace!', 'UI');
    return nextNodes.map((existingNode) => existingNode.id === node.id ? { ...existingNode, extent: 'parent' as const } : existingNode);
  }
  return nextNodes.map((existingNode) => existingNode.id === node.id ? { ...existingNode, parentId: undefined, position: absPos, extent: undefined } : existingNode);
};

/**
 * Applies internal position movement within the same parent container and resizes container accordingly.
 *
 * @param node Moving node
 * @param finalNode Node object with updated position
 * @param nextNodes Canvas nodes array
 * @param oldParentId Parent container ID
 * @param get Store state getter
 * @returns Updated array of canvas nodes
 */
const applyInternalMove = (node: Node, finalNode: Node, nextNodes: Node[], oldParentId: string, get: () => FlowState) => {
  const parent = nextNodes.find((parentNode) => parentNode.id === oldParentId);
  let resultNodes: Node[];

  if ((parent?.type === 'Deployment' || parent?.type === 'StatefulSet' || parent?.type === 'ReplicaSet') && node.type === 'Pod') {
    const { updatedDeployment, laidOut } = syncDeployment(parent, nextNodes, 0, get, finalNode);
    const filtered = nextNodes.filter((existingNode) => (existingNode.parentId !== oldParentId || existingNode.type !== 'Pod') && existingNode.id !== node.id);
    resultNodes = [...filtered.map((existingNode) => existingNode.id === oldParentId ? updatedDeployment : existingNode), ...laidOut];
  } else {
    resultNodes = nextNodes.map((existingNode) => existingNode.id === node.id ? { ...existingNode, position: finalNode.position, extent: 'parent' as const } : existingNode);
  }

  return syncContainerSize(oldParentId, resultNodes);
};

/**
 * Handles overall drop parenting logic (re-parenting, detaching, or internal position movement).
 *
 * @param node Dropped node
 * @param finalNode Final node object state
 * @param nextNodes Canvas nodes array
 * @param hoveredId Hovered container ID if dropping inside
 * @param detachingId Detaching container ID if dropping outside
 * @param get Store state getter
 * @returns Reconciled array of canvas nodes
 */
export const handleDropParenting = (node: Node, finalNode: Node, nextNodes: Node[], hoveredId: string | null, detachingId: string | null, get: () => FlowState) => {
  const oldParentId = node.parentId;
  const absPos = getAbsPos(node.id, nextNodes, finalNode);

  if (hoveredId && hoveredId !== oldParentId) {
    return applyNewParent(node, nextNodes, hoveredId, absPos, get, finalNode);
  }

  if (detachingId && oldParentId === detachingId) {
    return applyDetachment(node, nextNodes, oldParentId, absPos, get);
  }

  if (oldParentId) {
    return applyInternalMove(node, finalNode, nextNodes, oldParentId, get);
  }

  return nextNodes;
};

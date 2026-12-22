import { Node } from '@xyflow/react';
import { resolveGlobalCollisions } from '@/features/canvas/helpers';
import {
  createNodeMap,
  getAbsoluteNodePosition,
  getNodeSize,
  LayoutNodeLike,
  LayoutPoint,
} from '@/features/canvas/layoutGeometry';

/** Alignment guide line coordinates shown while dragging a node. */
export interface AlignmentGuideLines {
  horizontal: number | null;
  vertical: number | null;
  snapX?: number;
  snapY?: number;
}

/** Bounding box of a node used for alignment calculations. */
export interface NodeBounds {
  left: number;
  right: number;
  centerX: number;
  top: number;
  bottom: number;
  centerY: number;
  width: number;
  height: number;
}

/** Result of matching a dragged node against an alignment target. */
export interface MatchResult {
  line: number;
  snap: number;
}

/**
 * Calculates absolute or relative bounding dimensions for a given node.
 */
export const getNodeBounds = (node: Node, absolutePosition?: LayoutPoint): NodeBounds => {
  const { width, height } = getNodeSize(node);
  const left = absolutePosition?.x ?? node.position.x;
  const top = absolutePosition?.y ?? node.position.y;

  return {
    left,
    right: left + width,
    centerX: left + width / 2,
    top,
    bottom: top + height,
    centerY: top + height / 2,
    width,
    height,
  };
};

/**
 * Checks for vertical alignment matches (X-axis alignment) between dragging node and target node.
 */
export const checkVerticalMatch = (
  drag: NodeBounds,
  target: NodeBounds,
  threshold: number
): MatchResult | null => {
  if (Math.abs(drag.left - target.left) <= threshold) {
    return { line: target.left, snap: target.left };
  }
  if (Math.abs(drag.centerX - target.centerX) <= threshold) {
    return { line: target.centerX, snap: target.centerX - drag.width / 2 };
  }
  if (Math.abs(drag.right - target.right) <= threshold) {
    return { line: target.right, snap: target.right - drag.width };
  }
  if (Math.abs(drag.left - target.right) <= threshold) {
    return { line: target.right, snap: target.right };
  }
  if (Math.abs(drag.right - target.left) <= threshold) {
    return { line: target.left, snap: target.left - drag.width };
  }
  return null;
};

/**
 * Checks for horizontal alignment matches (Y-axis alignment) between dragging node and target node.
 */
export const checkHorizontalMatch = (
  drag: NodeBounds,
  target: NodeBounds,
  threshold: number
): MatchResult | null => {
  if (Math.abs(drag.top - target.top) <= threshold) {
    return { line: target.top, snap: target.top };
  }
  if (Math.abs(drag.centerY - target.centerY) <= threshold) {
    return { line: target.centerY, snap: target.centerY - drag.height / 2 };
  }
  if (Math.abs(drag.bottom - target.bottom) <= threshold) {
    return { line: target.bottom, snap: target.bottom - drag.height };
  }
  if (Math.abs(drag.top - target.bottom) <= threshold) {
    return { line: target.bottom, snap: target.bottom };
  }
  if (Math.abs(drag.bottom - target.top) <= threshold) {
    return { line: target.top, snap: target.top - drag.height };
  }
  return null;
};

/**
 * Finds vertical alignment match against peer canvas nodes.
 */
const findPeerVerticalGuide = (
  dragBounds: NodeBounds,
  peers: Node[],
  threshold: number,
  nodeMap: Map<string, LayoutNodeLike>
): MatchResult | null => {
  for (const peer of peers) {
    const peerBounds = getNodeBounds(peer, getAbsoluteNodePosition(peer, nodeMap));
    const match = checkVerticalMatch(dragBounds, peerBounds, threshold);
    if (match) return match;
  }
  return null;
};

/**
 * Finds horizontal alignment match against peer canvas nodes.
 */
const findPeerHorizontalGuide = (
  dragBounds: NodeBounds,
  peers: Node[],
  threshold: number,
  nodeMap: Map<string, LayoutNodeLike>
): MatchResult | null => {
  for (const peer of peers) {
    const peerBounds = getNodeBounds(peer, getAbsoluteNodePosition(peer, nodeMap));
    const match = checkHorizontalMatch(dragBounds, peerBounds, threshold);
    if (match) return match;
  }
  return null;
};

/**
 * Finds fallback alignment match against nearest canvas grid interval.
 */
const findGridGuide = (
  coord: number,
  gridGap: number,
  threshold: number
): MatchResult | null => {
  const nearestGrid = Math.round(coord / gridGap) * gridGap;
  if (Math.abs(coord - nearestGrid) <= Math.min(threshold, 4)) {
    return { line: nearestGrid, snap: nearestGrid };
  }
  return null;
};

/**
 * Calculates smart alignment guide lines by comparing dragging node coordinates
 * with peer nodes and canvas grid lines.
 */
export const calculateAlignmentGuides = (
  draggingNode: Node,
  allNodes: Node[],
  threshold: number = 8,
  gridGap: number = 24
): AlignmentGuideLines => {
  const nodeMap = createNodeMap(allNodes);
  const dragBounds = getNodeBounds(draggingNode, getAbsoluteNodePosition(draggingNode, nodeMap));
  const peers = allNodes.filter(
    (n) => n.id !== draggingNode.id && n.parentId === draggingNode.parentId
  );

  const vMatch = findPeerVerticalGuide(dragBounds, peers, threshold, nodeMap)
    ?? findGridGuide(dragBounds.left, gridGap, threshold);

  const hMatch = findPeerHorizontalGuide(dragBounds, peers, threshold, nodeMap)
    ?? findGridGuide(dragBounds.top, gridGap, threshold);

  return {
    vertical: vMatch?.line ?? null,
    horizontal: hMatch?.line ?? null,
    snapX: vMatch?.snap,
    snapY: hMatch?.snap,
  };
};

/**
 * Snaps all canvas nodes onto the nearest canvas grid intervals and resolves collisions.
 *
 * @param nodes Array of canvas nodes
 * @param gridGap Grid step size (default 24px)
 * @returns Updated array of nodes snapped cleanly to grid
 */
export const alignAllNodesToGrid = (nodes: Node[], gridGap: number = 24): Node[] => {
  const nodeMap = createNodeMap(nodes);
  const snappedAbsolutePositions = new Map<string, LayoutPoint>();

  nodes.forEach((node) => {
    const absolutePosition = getAbsoluteNodePosition(node, nodeMap);
    const snapped = {
      x: Math.max(0, Math.round(absolutePosition.x / gridGap) * gridGap),
      y: Math.max(0, Math.round(absolutePosition.y / gridGap) * gridGap),
    };
    if (node.id) {
      snappedAbsolutePositions.set(node.id, snapped);
    }
  });

  const snappedNodes = nodes.map((node) => {
    const absolutePosition = getAbsoluteNodePosition(node, nodeMap);
    const snappedAbsolute = (node.id ? snappedAbsolutePositions.get(node.id) : undefined) ?? {
      x: Math.max(0, Math.round(absolutePosition.x / gridGap) * gridGap),
      y: Math.max(0, Math.round(absolutePosition.y / gridGap) * gridGap),
    };

    if (node.parentId) {
      const parentSnapped = snappedAbsolutePositions.get(node.parentId);
      const parent = nodeMap.get(node.parentId);
      const parentAbsolute = parentSnapped ?? (parent ? getAbsoluteNodePosition(parent, nodeMap) : { x: 0, y: 0 });
      return {
        ...node,
        position: {
          x: snappedAbsolute.x - parentAbsolute.x,
          y: snappedAbsolute.y - parentAbsolute.y,
        },
      };
    }

    return {
      ...node,
      position: { x: snappedAbsolute.x, y: snappedAbsolute.y },
    };
  });

  // Resolve any collision overlaps after snapping top-level nodes
  return resolveGlobalCollisions(snappedNodes);
};

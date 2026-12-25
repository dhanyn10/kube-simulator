import { getBezierPath, Position, type Node } from '@xyflow/react';
import { getDomMeasuredNodeSize } from '@/features/canvas/helpers';

export interface MiniMapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MiniMapPoint {
  x: number;
  y: number;
}

export interface MiniMapEdgePath {
  id: string;
  path: string;
  color: string;
}

const DEFAULT_EDGE_COLOR = '#6366f1';

/**
 * Resolves the rendered size of a node in the minimap. Container/child nodes keep
 * their exact layout dimensions, while leaf cards prefer DOM-measured dimensions.
 */
export const resolveMiniMapNodeSize = (
  node: Node | undefined,
  id: string,
  width: number,
  height: number
) => {
  const isContainer = ['Deployment', 'StatefulSet', 'Namespace', 'ReplicaSet'].includes(node?.type || '');
  const isChild = Boolean(node?.parentId || (node?.data as any)?.parentId);
  const fallbackWidth = node?.measured?.width ?? node?.width ?? width;
  const fallbackHeight = node?.measured?.height ?? node?.height ?? height;

  if (isContainer || isChild) {
    return { finalWidth: fallbackWidth, finalHeight: fallbackHeight };
  }

  const domSize = getDomMeasuredNodeSize(id);
  const finalWidth = domSize.width > 0 ? domSize.width : fallbackWidth;
  const finalHeight = domSize.height > 0 ? domSize.height : fallbackHeight;

  return { finalWidth, finalHeight };
};

/**
 * Computes a node's absolute flow position by summing parent offsets.
 */
export const resolveAbsoluteNodePosition = (
  node: any,
  nodeById: Map<string, any>,
  visited: Set<string> = new Set()
): MiniMapPoint => {
  const position = node?.position ?? { x: 0, y: 0 };
  const parentId = node?.parentId ?? node?.data?.parentId;
  if (!parentId || visited.has(node?.id)) {
    return { x: position.x, y: position.y };
  }

  visited.add(node?.id);
  const parent = nodeById.get(parentId);
  if (!parent) {
    return { x: position.x, y: position.y };
  }

  const parentPos = resolveAbsoluteNodePosition(parent, nodeById, visited);
  return { x: parentPos.x + position.x, y: parentPos.y + position.y };
};

/**
 * Clips the ray from a rect center toward a target point at the rect boundary.
 */
export const clipLineToRectBoundary = (
  center: MiniMapPoint,
  toward: MiniMapPoint,
  rect: MiniMapRect
): MiniMapPoint => {
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  if (dx === 0 && dy === 0) {
    return { x: center.x, y: center.y };
  }

  const halfWidth = rect.width / 2;
  const halfHeight = rect.height / 2;
  const scaleX = dx !== 0 ? halfWidth / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const scaleY = dy !== 0 ? halfHeight / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const scale = Math.min(scaleX, scaleY);

  return {
    x: center.x + dx * scale,
    y: center.y + dy * scale,
  };
};

const sideFromHandleId = (handleId: unknown): Position | null => {
  if (typeof handleId !== 'string') return null;
  if (handleId.startsWith('top')) return Position.Top;
  if (handleId.startsWith('bottom')) return Position.Bottom;
  if (handleId.startsWith('left')) return Position.Left;
  if (handleId.startsWith('right')) return Position.Right;
  return null;
};

const inferSideFromRects = (
  isSource: boolean,
  sourceRect: MiniMapRect,
  targetRect: MiniMapRect
): Position => {
  const sourceCenter = {
    x: sourceRect.x + sourceRect.width / 2,
    y: sourceRect.y + sourceRect.height / 2,
  };
  const targetCenter = {
    x: targetRect.x + targetRect.width / 2,
    y: targetRect.y + targetRect.height / 2,
  };
  const dx = targetCenter.x - sourceCenter.x;
  const dy = targetCenter.y - sourceCenter.y;

  if (Math.abs(dx) >= Math.abs(dy)) {
    const targetIsRight = dx >= 0;
    if (isSource) return targetIsRight ? Position.Right : Position.Left;
    return targetIsRight ? Position.Left : Position.Right;
  }

  const targetIsBelow = dy >= 0;
  if (isSource) return targetIsBelow ? Position.Bottom : Position.Top;
  return targetIsBelow ? Position.Top : Position.Bottom;
};

const resolveSide = (
  handleId: unknown,
  isSource: boolean,
  sourceRect: MiniMapRect,
  targetRect: MiniMapRect
): Position => {
  return sideFromHandleId(handleId) ?? inferSideFromRects(isSource, sourceRect, targetRect);
};

const getHandlePoint = (rect: MiniMapRect, side: Position): MiniMapPoint => {
  if (side === Position.Top) return { x: rect.x + rect.width / 2, y: rect.y };
  if (side === Position.Bottom) return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
  if (side === Position.Left) return { x: rect.x, y: rect.y + rect.height / 2 };
  return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
};

const resolveEdgeColor = (
  edge: any,
  defaultColor: string | undefined,
  errorColor: string | undefined
): string => {
  if (edge?.data?.validationError && errorColor) return errorColor;
  if (typeof edge?.style?.stroke === 'string' && edge.style.stroke) return edge.style.stroke;
  return defaultColor || DEFAULT_EDGE_COLOR;
};

const buildTargetRect = (
  target: any,
  nodeById: Map<string, any>
): MiniMapRect => {
  const absPos = resolveAbsoluteNodePosition(target, nodeById);
  const { finalWidth, finalHeight } = resolveMiniMapNodeSize(
    target,
    String(target.id),
    target?.measured?.width ?? target?.width ?? 0,
    target?.measured?.height ?? target?.height ?? 0
  );
  return { x: absPos.x, y: absPos.y, width: finalWidth, height: finalHeight };
};

/**
 * Builds minimap edge Bezier paths for every outgoing edge of the source node.
 * Uses the same getBezierPath geometry and handle sides as the canvas edges so
 * the minimap curves match the canvas curves.
 */
export const buildMiniMapEdgeLines = (
  sourceId: string,
  sourceRect: MiniMapRect,
  nodes: any[],
  edges: any[],
  defaultColor?: string,
  errorColor?: string
): MiniMapEdgePath[] => {
  if (!edges?.length || !nodes?.length) return [];

  const nodeById = new Map<string, any>(nodes.map((n) => [String(n.id), n]));
  const lines: MiniMapEdgePath[] = [];

  for (const edge of edges) {
    if (String(edge?.source) !== String(sourceId) || edge?.hidden) continue;
    if (String(edge?.source) === String(edge?.target)) continue;

    const target = nodeById.get(String(edge?.target));
    if (!target || target.hidden) continue;

    const targetRect = buildTargetRect(target, nodeById);
    const sourceSide = resolveSide(edge.sourceHandle, true, sourceRect, targetRect);
    const targetSide = resolveSide(edge.targetHandle, false, sourceRect, targetRect);
    const sourcePoint = getHandlePoint(sourceRect, sourceSide);
    const targetPoint = getHandlePoint(targetRect, targetSide);
    const [path] = getBezierPath({
      sourceX: sourcePoint.x,
      sourceY: sourcePoint.y,
      sourcePosition: sourceSide,
      targetX: targetPoint.x,
      targetY: targetPoint.y,
      targetPosition: targetSide,
    });

    lines.push({
      id: String(edge.id ?? `${edge.source}-${edge.target}`),
      path,
      color: resolveEdgeColor(edge, defaultColor, errorColor),
    });
  }

  return lines;
};

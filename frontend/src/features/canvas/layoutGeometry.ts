import { POD_MIN_DIMENSIONS } from '@/features/canvas/podSizing';

export interface LayoutPoint {
  x: number;
  y: number;
}

export interface LayoutNodeLike {
  id?: string;
  position?: LayoutPoint;
  parentId?: string;
  width?: number | null;
  height?: number | null;
  measured?: { width?: number | null; height?: number | null };
  type?: string;
  internals?: { positionAbsolute?: LayoutPoint };
  positionAbsolute?: LayoutPoint;
}

export interface LayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface FitViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface FitViewportOptions {
  padding?: number;
  minZoom?: number;
  maxZoom?: number;
}

export const DEFAULT_NODE_WIDTH = 240;
export const DEFAULT_NODE_HEIGHT = 120;
export const DEFAULT_FIT_PADDING = 0.05;
export const DEFAULT_FIT_MIN_ZOOM = 0.5;
export const DEFAULT_FIT_MAX_ZOOM = 1.2;
export const DEFAULT_CANVAS_GRID_SIZE = 24;
export const MIN_CANVAS_GRID_SIZE = 8;
export const MAX_CANVAS_GRID_SIZE = 64;

/** Normalizes a canvas grid snap size into a safe rounded pixel range. */
export const normalizeCanvasGridSize = (value: unknown): number => {
  const numericValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numericValue)) return DEFAULT_CANVAS_GRID_SIZE;
  return Math.min(MAX_CANVAS_GRID_SIZE, Math.max(MIN_CANVAS_GRID_SIZE, Math.round(numericValue)));
};

const NODE_DEFAULT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  Pod: { width: POD_MIN_DIMENSIONS.width, height: POD_MIN_DIMENSIONS.height },
  Deployment: { width: 320, height: 160 },
  StatefulSet: { width: 320, height: 160 },
  ReplicaSet: { width: 320, height: 160 },
  Service: { width: 180, height: 120 },
  Namespace: { width: 600, height: 400 },
  Internet: { width: 180, height: 120 },
  Ingress: { width: 200, height: 120 },
  HPA: { width: 180, height: 140 },
  VPA: { width: 180, height: 140 },
  ResourceLimit: { width: 180, height: 140 },
  PVC: { width: 180, height: 120 },
  ConfigMap: { width: 160, height: 100 },
  Secret: { width: 160, height: 100 },
  Role: { width: 160, height: 100 },
  IAM: { width: 160, height: 100 },
  Worker: { width: 180, height: 120 },
};

const isPositiveFinite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const isFinitePoint = (point: LayoutPoint | undefined | null): point is LayoutPoint =>
  !!point && Number.isFinite(point.x) && Number.isFinite(point.y);

/** Returns fallback dimensions for a node type, or the generic default. */
export const getDefaultNodeDimensions = (nodeType?: string): { width: number; height: number } => {
  if (nodeType && NODE_DEFAULT_DIMENSIONS[nodeType]) {
    return { ...NODE_DEFAULT_DIMENSIONS[nodeType] };
  }
  return { width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT };
};

/** Returns the default center offset for a newly dropped node type (zero when unknown). */
export const getNodeCenterOffset = (nodeType?: string): { x: number; y: number } => {
  if (!nodeType || !NODE_DEFAULT_DIMENSIONS[nodeType]) {
    return { x: 0, y: 0 };
  }
  const dimensions = NODE_DEFAULT_DIMENSIONS[nodeType];
  return { x: dimensions.width / 2, y: dimensions.height / 2 };
};

const resolvePositiveDimension = (
  measured: number | null | undefined,
  declared: number | null | undefined,
  fallback: number
): number => {
  if (isPositiveFinite(measured)) return measured;
  if (isPositiveFinite(declared)) return declared;
  return fallback;
};

/** Resolves node dimensions preferring measured size, declared size, then type defaults. */
export const getNodeSize = (
  node: Pick<LayoutNodeLike, 'type' | 'width' | 'height' | 'measured'>
): { width: number; height: number } => {
  const fallback = getDefaultNodeDimensions(node.type);
  return {
    width: resolvePositiveDimension(node.measured?.width, node.width, fallback.width),
    height: resolvePositiveDimension(node.measured?.height, node.height, fallback.height),
  };
};

/** Builds an id lookup map for nodes that have an id. */
export const createNodeMap = (nodes: readonly LayoutNodeLike[]): Map<string, LayoutNodeLike> => {
  const map = new Map<string, LayoutNodeLike>();
  nodes.forEach((node) => {
    if (node.id) {
      map.set(node.id, node);
    }
  });
  return map;
};

/** Returns true when the node carries a valid absolute position from React Flow internals. */
const getExplicitAbsolutePosition = (node: LayoutNodeLike): LayoutPoint | null => {
  if (isFinitePoint(node.internals?.positionAbsolute)) {
    return { ...node.internals.positionAbsolute };
  }
  if (isFinitePoint(node.positionAbsolute)) {
    return { ...node.positionAbsolute };
  }
  return null;
};

const resolveAbsolutePosition = (
  node: LayoutNodeLike,
  nodeMap: Map<string, LayoutNodeLike>,
  visited: Set<string>
): LayoutPoint => {
  const explicit = getExplicitAbsolutePosition(node);
  if (explicit) return explicit;

  const local = isFinitePoint(node.position) ? node.position : { x: 0, y: 0 };
  if (!node.parentId) return { x: local.x, y: local.y };
  if (visited.has(node.parentId)) return { x: local.x, y: local.y };

  const parent = nodeMap.get(node.parentId);
  if (!parent) return { x: local.x, y: local.y };

  if (node.id) visited.add(node.id);
  const parentPosition = resolveAbsolutePosition(parent, nodeMap, visited);
  return { x: parentPosition.x + local.x, y: parentPosition.y + local.y };
};

/**
 * Resolves a node's absolute canvas position, preferring React Flow's computed absolute
 * position and falling back to recursive parent offsets with cycle protection.
 */
export const getAbsoluteNodePosition = (
  node: LayoutNodeLike,
  nodeMap: Map<string, LayoutNodeLike>
): LayoutPoint => resolveAbsolutePosition(node, nodeMap, new Set());

/** Computes the union bounding box of all nodes using absolute positions and resolved sizes. */
export const getAbsoluteNodesBounds = (
  nodes: readonly LayoutNodeLike[],
  contextNodes: readonly LayoutNodeLike[] = nodes
): LayoutBounds | null => {
  if (nodes.length === 0) return null;

  const nodeMap = createNodeMap(contextNodes);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  nodes.forEach((node) => {
    const position = getAbsoluteNodePosition(node, nodeMap);
    const size = getNodeSize(node);
    if (position.x < minX) minX = position.x;
    if (position.y < minY) minY = position.y;
    if (position.x + size.width > maxX) maxX = position.x + size.width;
    if (position.y + size.height > maxY) maxY = position.y + size.height;
  });

  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return null;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
};

/** Calculates a clamped, centered viewport that fits every node inside the container. */
export const calculateFitViewport = (
  nodes: readonly LayoutNodeLike[],
  containerWidth: number,
  containerHeight: number,
  options: FitViewportOptions = {},
  contextNodes: readonly LayoutNodeLike[] = nodes
): FitViewport | null => {
  if (nodes.length === 0 || !isPositiveFinite(containerWidth) || !isPositiveFinite(containerHeight)) {
    return null;
  }

  const bounds = getAbsoluteNodesBounds(nodes, contextNodes);
  if (!bounds || !isPositiveFinite(bounds.width) || !isPositiveFinite(bounds.height)) {
    return null;
  }

  const rawPadding = options.padding ?? DEFAULT_FIT_PADDING;
  const padding = Number.isFinite(rawPadding) ? Math.min(Math.max(rawPadding, 0), 0.45) : DEFAULT_FIT_PADDING;
  const availableWidth = Math.max(1, containerWidth * (1 - padding * 2));
  const availableHeight = Math.max(1, containerHeight * (1 - padding * 2));

  const rawScale = Math.min(availableWidth / bounds.width, availableHeight / bounds.height);
  if (!isPositiveFinite(rawScale)) return null;

  const maxZoom = isPositiveFinite(options.maxZoom) ? options.maxZoom : DEFAULT_FIT_MAX_ZOOM;
  const minZoom = isPositiveFinite(options.minZoom) ? options.minZoom : DEFAULT_FIT_MIN_ZOOM;
  const zoom = Math.min(maxZoom, Math.max(minZoom, rawScale));

  const centerX = bounds.minX + bounds.width / 2;
  const centerY = bounds.minY + bounds.height / 2;

  return {
    x: containerWidth / 2 - centerX * zoom,
    y: containerHeight / 2 - centerY * zoom,
    zoom,
  };
};

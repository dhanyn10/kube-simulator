/**
 * Canvas feature - public API.
 *
 * Owns the logical canvas graph: automatic layout and geometry helpers,
 * internet profile chart math, the flow slice of the store, deployment Yoga
 * layout and shared node helpers. Consumers import from `@/features/canvas`.
 */


export { computeAutoLayout } from './autoLayout';
export type { LayoutNodeLike } from './layoutGeometry';
export { DEFAULT_NODE_WIDTH, DEFAULT_NODE_HEIGHT, DEFAULT_FIT_PADDING, DEFAULT_FIT_MIN_ZOOM, DEFAULT_FIT_MAX_ZOOM, DEFAULT_CANVAS_GRID_SIZE, normalizeCanvasGridSize, getDefaultNodeDimensions, getNodeCenterOffset, getNodeSize, createNodeMap, getAbsoluteNodePosition, getAbsoluteNodesBounds, calculateFitViewport } from './layoutGeometry';
export { syncRoleRulesFromConnections, shouldApplyTargetServiceSelector, syncConnectedSourceNode, syncConnectedTargetNode, checkPvcTopologyError } from './createFlowSlice';

import type { Node } from '@xyflow/react';
import type { K8sResourceType, K8sNodeData } from '@/types';
import type { FlowState } from '@/store/types';
import { sortNodes, resolveGlobalCollisions } from '@/features/canvas/helpers';
import { syncDeployment, isChildPodOf } from '@/store/nodeHelpers';
import { calculateCardLayoutWithYoga } from '@/features/canvas/deploymentYogaLayout';

/**
 * Synchronizes parent controller layout when adding a new pod inside a container.
 *
 * @param newNode Newly created node
 * @param nodes Array of canvas nodes
 * @param get Store state getter
 * @returns Sorted array of canvas nodes
 */
const handleAdditionSync = (newNode: Node, nodes: Node[], get: () => FlowState) => {
  if (newNode?.parentId && newNode?.type === 'Pod') {
    const parent = nodes.find((node) => node.id === newNode.parentId);
    if (parent?.type === 'Deployment' || parent?.type === 'StatefulSet' || parent?.type === 'ReplicaSet') {
      const { updatedDeployment, laidOut } = syncDeployment(parent, nodes, 1, get, newNode);
      const others = nodes.filter((node) => !isChildPodOf(node, newNode.parentId!) && node.id !== newNode.id);
      return sortNodes([...others.map((node) => node.id === newNode.parentId ? updatedDeployment : node), ...laidOut]);
    }
  }
  return sortNodes(nodes);
};

/**
 * Calculates initial card size based on resource node type.
 */
export const getInitialCardSize = (type: K8sResourceType, initialData: K8sNodeData): { width: number; height: number } => {
  if (type === 'Namespace') {
    return { width: 600, height: 400 };
  }
  if (type === 'Deployment' || type === 'StatefulSet') {
    return { width: 320, height: 160 };
  }
  return calculateCardLayoutWithYoga({ type, data: initialData });
};

/**
 * Computes updated dimension properties for a node after data change.
 */
export const computeNodeDimensions = (
  target: Node,
  updatedData: K8sNodeData
): Partial<Node> => {
  const isContainerOrNamespace = target.type === 'Namespace' || target.type === 'Deployment' || target.type === 'StatefulSet' || target.type === 'ReplicaSet';

  if (!isContainerOrNamespace) {
    const cardLayout = calculateCardLayoutWithYoga({
      type: target.type,
      width: target.width,
      height: target.height,
      data: updatedData,
    });
    const cleanStyle = { ...target.style };
    delete (cleanStyle as any).height;
    return {
      width: cardLayout.width,
      height: cardLayout.height,
      measured: { width: cardLayout.width, height: cardLayout.height },
      style: { ...cleanStyle, width: cardLayout.width, minHeight: cardLayout.height },
    };
  }

  return {};
};

// -- ACTION IMPLEMENTATIONS --

const parseTransformValue = (transform: string, prefix: string): string | null => {
  const startIdx = transform.indexOf(prefix);
  if (startIdx === -1) return null;
  const valueStart = startIdx + prefix.length;
  const endIdx = transform.indexOf(')', valueStart);
  if (endIdx === -1) return null;
  return transform.slice(valueStart, endIdx);
};

const parseViewportTransform = (transform: string): { x: number; y: number; zoom: number } => {
  let x = 0;
  let y = 0;
  let zoom = 1;

  const translateRaw =
    parseTransformValue(transform, 'translate3d(') ??
    parseTransformValue(transform, 'translate(');
  if (translateRaw) {
    const parts = translateRaw.split(',');
    x = Number.parseFloat(parts[0]) || 0;
    y = Number.parseFloat(parts[1]) || 0;
  }

  const scaleRaw = parseTransformValue(transform, 'scale(');
  if (scaleRaw) {
    zoom = Number.parseFloat(scaleRaw) || 1;
  }

  return { x, y, zoom };
};

export const getCanvasCenterPosition = (cardSize: { width: number; height: number }): { x: number; y: number } => {
  const container =
    globalThis.document?.getElementById('canvas-main') ||
    globalThis.document?.querySelector('.react-flow__renderer') ||
    globalThis.document?.querySelector('.react-flow');

  const rect = container?.getBoundingClientRect();
  const containerWidth = rect && rect.width > 0 ? rect.width : (globalThis.innerWidth || 800);
  const containerHeight = rect && rect.height > 0 ? rect.height : (globalThis.innerHeight || 600);

  const viewportEl = globalThis.document?.querySelector('.react-flow__viewport') as HTMLElement | null;
  const { x: viewportX, y: viewportY, zoom } = parseViewportTransform(viewportEl?.style?.transform || viewportEl?.getAttribute?.('style') || '');

  const centerX = (containerWidth / 2 - viewportX) / zoom;
  const centerY = (containerHeight / 2 - viewportY) / zoom;

  return {
    x: Math.round(centerX - cardSize.width / 2),
    y: Math.round(centerY - cardSize.height / 2),
  };
};

export const getNextTopZIndex = (nodes: Node[]): number => {
  let maxZ = 0;
  for (const node of nodes) {
    const z = node.zIndex ?? (Number(node.style?.zIndex) || 0);
    if (z > maxZ) maxZ = z;
  }
  return maxZ + 1;
};

export const buildNodesAfterAddition = (
  newNode: Node,
  currentNodes: Node[],
  position: { x: number; y: number } | undefined,
  get: () => FlowState
): Node[] => {
  if (!position) {
    const deselectedNodes = currentNodes.map((node) => (node.selected ? { ...node, selected: false } : node));
    return [...deselectedNodes, newNode];
  }
  const syncedNodes = handleAdditionSync(newNode, [...currentNodes, newNode], get);
  return resolveGlobalCollisions(syncedNodes, newNode.id);
};

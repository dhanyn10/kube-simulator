import { K8sNodeData } from '@/types';
import {
  getPodMinimumSize,
  calculatePodAttachedHeight,
} from '@/features/canvas/podSizing';
import { calculateCardContentExtraHeight } from './cardContentHeights';
import { buildAttachedContainerYogaNode } from './yogaAttachedNode';
import { getYogaInstanceSync, type YogaEngine } from './yogaEngine';

const CARD_BASE_DIMENSIONS: Record<string, { minWidth: number; minHeight: number }> = {
  Service: { minWidth: 150, minHeight: 88 },
  Ingress: { minWidth: 160, minHeight: 96 },
  PVC: { minWidth: 150, minHeight: 88 },
  HPA: { minWidth: 160, minHeight: 84 },
  VPA: { minWidth: 160, minHeight: 84 },
  ResourceLimit: { minWidth: 160, minHeight: 84 },
  ConfigMap: { minWidth: 150, minHeight: 80 },
  Secret: { minWidth: 150, minHeight: 80 },
  Role: { minWidth: 150, minHeight: 80 },
  Internet: { minWidth: 140, minHeight: 70 },
};

/**
 * Returns base dimensions for a node type fallback.
 */
const getNodeBaseDimensions = (nodeType: string): { minWidth: number; minHeight: number } => {
  return CARD_BASE_DIMENSIONS[nodeType] ?? { minWidth: 168, minHeight: 80 };
};

/**
 * Calculates card dimensions for a Pod node.
 */
const calculatePodCardDimensions = (
  node: { width?: number; height?: number },
  data: K8sNodeData
): { width: number; height: number } => {
  const minSize = getPodMinimumSize(data);
  const width = data.isManuallyResized ? Math.max(node.width || 0, minSize.width) : minSize.width;
  const height = data.isManuallyResized ? Math.max(node.height || 0, minSize.height) : minSize.height;
  return { width, height };
};

/**
 * Builds Yoga layout sub-tree for card node and returns calculated dimensions.
 */
const calculateYogaCardLayout = (
  yoga: YogaEngine,
  computedWidth: number,
  baseMinHeight: number,
  data: K8sNodeData,
  node: { width?: number; height?: number }
): { width: number; height: number } => {
  const rootNode = yoga.Node.create();
  rootNode.setFlexDirection(yoga.FLEX_DIRECTION_COLUMN);
  rootNode.setPadding(yoga.EDGE_ALL, 12);
  rootNode.setWidth(computedWidth);

  const headerNode = yoga.Node.create();
  headerNode.setWidth(computedWidth - 24);
  headerNode.setMinHeight(24);
  rootNode.insertChild(headerNode, 0);

  const bodyNode = yoga.Node.create();
  bodyNode.setWidth(computedWidth - 24);
  bodyNode.setMinHeight(baseMinHeight - 48);
  rootNode.insertChild(bodyNode, 1);

  const attachedNode = buildAttachedContainerYogaNode(yoga, data, computedWidth - 24);
  if (attachedNode) {
    rootNode.insertChild(attachedNode, 2);
  }

  rootNode.calculateLayout(computedWidth, undefined, yoga.DIRECTION_LTR);

  let finalWidth = rootNode.getComputedWidth();
  let finalHeight = rootNode.getComputedHeight();
  rootNode.freeRecursive();

  if (data.isManuallyResized) {
    finalWidth = node.width || finalWidth;
    finalHeight = node.height || finalHeight;
  }

  return {
    width: Math.ceil(finalWidth),
    height: Math.ceil(finalHeight),
  };
};

/**
 * Calculates intrinsic layout dimensions for standalone card nodes (Service, Ingress, PVC, ConfigMap, Secret, Role, HPA, ResourceLimit, Internet, Pod)
 * using Yoga flexbox engine.
 *
 * @param node - The React Flow node or node data object.
 * @param yogaSync - Optional pre-loaded Yoga Layout engine instance.
 * @returns Computed width and height for the card node.
 */
export const calculateCardLayoutWithYoga = (
  node: { type?: string; width?: number; height?: number; data?: any },
  yogaSync?: YogaEngine | null
): { width: number; height: number } => {
  const yoga = yogaSync === null ? null : (yogaSync || getYogaInstanceSync());
  const data: K8sNodeData = (node.data as unknown as K8sNodeData) || ({} as K8sNodeData);
  const nodeType = node.type || data.type || '';

  if (nodeType === 'Pod') {
    return calculatePodCardDimensions(node, data);
  }

  const { minWidth: baseMinWidth, minHeight: rawBaseMinHeight } = getNodeBaseDimensions(nodeType);
  const extraContentHeight = calculateCardContentExtraHeight(nodeType, data);
  const baseMinHeight = rawBaseMinHeight + extraContentHeight;

  const attachedHeight = calculatePodAttachedHeight(data);
  const textLabelLength = String(data.label || '').length;
  const computedLabelWidth = textLabelLength * 7 + 36;
  const computedWidth = Math.max(baseMinWidth, computedLabelWidth);
  const computedHeight = baseMinHeight + attachedHeight;

  if (!yoga) {
    const width = data.isManuallyResized ? (node.width || computedWidth) : computedWidth;
    const height = data.isManuallyResized ? (node.height || computedHeight) : computedHeight;
    return { width, height };
  }

  return calculateYogaCardLayout(yoga, computedWidth, baseMinHeight, data, node);
};

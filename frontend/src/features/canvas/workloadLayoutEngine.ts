import { Node } from '@xyflow/react';
import { K8sNodeData, PodLayoutMode } from '@/types';
import {
  getPodMinimumSize,
  getPodVisibleBadges,
  calculatePodBaseHeight,
  calculatePodContentHeight,
  calculatePodConfigMapVarsHeight,
  POD_MIN_DIMENSIONS,
} from '@/features/canvas/podSizing';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import { getPodSpacing } from '@/features/canvas/layoutHelpers';
import { buildAttachedContainerYogaNode } from './yogaAttachedNode';
import { getYogaInstanceSync, type YogaEngine } from './yogaEngine';
import {
  CONTAINER_HORIZONTAL_PADDING,
  getPodLayoutMode,
  getPodLayoutWidth,
} from './containerLayoutMetrics';

/**
 * Calculates bottom padding for Deployment container based on attached resource badges.
 */
const calculateBottomPadding = (data: K8sNodeData): number => {
  const rolesCount = data.roles?.length ?? 0;
  const configMapsCount = data.configMaps?.length ?? 0;
  const secretsCount = data.secrets?.length ?? 0;
  const hpasCount = data.hpas?.length ?? 0;
  const vpasCount = data.vpas?.length ?? 0;
  const resourceLimitsCount = data.resourceLimits?.length ?? 0;
  const totalCount = rolesCount + configMapsCount + secretsCount + hpasCount + vpasCount + resourceLimitsCount;

  if (totalCount === 0) return 40;
  const rows = Math.max(1, Math.ceil(totalCount / 3));
  return 40 + rows * 36;
};

/**
 * Builds Yoga sub-tree node for an individual Pod card.
 */
const buildPodYogaSubTree = (
  yoga: YogaEngine,
  pod: Node,
  _idx: number,
  isLastPod: boolean,
  deployment: Node,
  mode: PodLayoutMode
) => {
  const podData = (pod.data as unknown as K8sNodeData) || ({} as K8sNodeData);
  const parentData = deployment.data as unknown as K8sNodeData;
  const visibleBadges = getPodVisibleBadges(podData);

  const { isMegaPod } = getPodReplicaInfo(podData);
  const minSize = getPodMinimumSize(podData, parentData);

  const podWidth = getPodLayoutWidth(pod, parentData);

  const baseHeight = calculatePodBaseHeight(podData, podWidth, visibleBadges, isMegaPod);
  const contentHeight = calculatePodContentHeight(podData, podWidth);

  const podYogaNode = yoga.Node.create();
  podYogaNode.setFlexDirection(yoga.FLEX_DIRECTION_COLUMN);
  podYogaNode.setWidth(podWidth);
  podYogaNode.setHeightAuto();
  podYogaNode.setMinHeight(minSize.height);

  const isGrid = mode === 'grid';
  if (isGrid) {
    podYogaNode.setFlexGrow(0);
    podYogaNode.setFlexShrink(0);
  } else {
    const podSpacing = getPodSpacing(isMegaPod);
    podYogaNode.setMargin(yoga.EDGE_BOTTOM, isLastPod ? 0 : podSpacing);
  }

  const baseYogaNode = yoga.Node.create();
  baseYogaNode.setWidth(podWidth);
  baseYogaNode.setMinHeight(baseHeight);
  podYogaNode.insertChild(baseYogaNode, 0);

  const contentYogaNode = yoga.Node.create();
  contentYogaNode.setWidth(podWidth);
  contentYogaNode.setMinHeight(contentHeight);
  podYogaNode.insertChild(contentYogaNode, 1);

  let childIndex = 2;
  const configMapVarsHeight = calculatePodConfigMapVarsHeight(podData, parentData);
  if (configMapVarsHeight > 0) {
    const cmYogaNode = yoga.Node.create();
    cmYogaNode.setWidth(podWidth);
    cmYogaNode.setMinHeight(configMapVarsHeight);
    podYogaNode.insertChild(cmYogaNode, childIndex++);
  }

  const attachedContainerNode = buildAttachedContainerYogaNode(yoga, podData, podWidth);
  if (attachedContainerNode) {
    podYogaNode.insertChild(attachedContainerNode, childIndex);
  }

  return podYogaNode;
};

/** Inputs for the non-Yoga fallback pod layout algorithm. */
export interface FallbackLayoutConfig {
  pods: Node[];
  paddingX: number;
  paddingY: number;
  bottomPadding: number;
  minHeight: number;
  deploymentWidth: number;
  data: K8sNodeData;
  deployment: Node;
}

const getFallbackGridColumns = (
  pods: Node[],
  data: K8sNodeData,
  deploymentWidth: number
) => {
  if (pods.length === 0) return 1;
  const gap = getPodSpacing();
  const innerWidth = Math.max(1, deploymentWidth - CONTAINER_HORIZONTAL_PADDING * 2);
  const widestPod = Math.max(1, ...pods.map(pod => getPodLayoutWidth(pod, data)));
  return Math.max(1, Math.floor((innerWidth + gap) / (widestPod + gap)));
};

const getFallbackRowHeights = (pods: Node[], data: K8sNodeData, columns: number) => {
  const rowHeights: number[] = [];
  pods.forEach((pod, idx) => {
    const row = Math.floor(idx / columns);
    const podData = (pod.data as unknown as K8sNodeData) || ({} as K8sNodeData);
    const height = getPodMinimumSize(podData, data).height;
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, height);
  });
  return rowHeights;
};

const getFallbackRowTops = (rowHeights: number[], paddingY: number, gap: number) => {
  let rowY = paddingY;
  return rowHeights.map((height, row) => {
    const top = rowY;
    rowY += height + (row < rowHeights.length - 1 ? gap : 0);
    return top;
  });
};

/**
 * Fallback layout calculation when Yoga engine instance is not available synchronously.
 */
const calculateFallbackLayout = (config: FallbackLayoutConfig) => {
  const { pods, paddingX, paddingY, bottomPadding, minHeight, deploymentWidth, data, deployment } = config;
  const isGrid = getPodLayoutMode(data) === 'grid';
  const gap = getPodSpacing();
  const columns = isGrid ? getFallbackGridColumns(pods, data, deploymentWidth) : 1;
  const rowHeights = isGrid ? getFallbackRowHeights(pods, data, columns) : [];
  const rowTops = isGrid ? getFallbackRowTops(rowHeights, paddingY, gap) : [];
  const columnWidth = isGrid
    ? Math.max(1, ...pods.map(pod => getPodLayoutWidth(pod, data)))
    : 0;

  let currentY = paddingY;
  const laidOutPods = pods.map((pod, idx) => {
    const podData = (pod.data as unknown as K8sNodeData) || ({} as K8sNodeData);
    const minSize = getPodMinimumSize(podData, data);
    const podW = getPodLayoutWidth(pod, data);
    const isMegaPod = getPodReplicaInfo(podData).isMegaPod;
    const podH = minSize.height;

    const pos = isGrid
      ? {
        x: paddingX + (idx % columns) * (columnWidth + gap),
        y: rowTops[Math.floor(idx / columns)],
      }
      : { x: paddingX, y: currentY };
    const isLastPod = idx === pods.length - 1;
    const spacing = isLastPod ? 0 : getPodSpacing(isMegaPod);
    if (!isGrid) currentY += podH + spacing;

    const cleanStyle = { ...pod.style };
    delete (cleanStyle as any).height;

    return {
      ...pod,
      width: podW,
      height: podH,
      measured: { width: podW, height: podH },
      style: {
        ...cleanStyle,
        width: podW,
        minHeight: Math.max(Number((pod.style as any)?.minHeight) || 0, minSize.height),
      },
      position: pos,
    };
  });

  const lastRowIndex = rowHeights.length - 1;
  let gridBottom = minHeight;
  if (lastRowIndex >= 0) {
    const lastRowTop = rowTops[lastRowIndex];
    const lastRowHeight = rowHeights[lastRowIndex];
    gridBottom = lastRowTop + lastRowHeight + bottomPadding;
  }
  const contentHeight = isGrid ? gridBottom : currentY + bottomPadding;
  const calculatedHeight = pods.length === 0 ? minHeight : contentHeight;
  const width = data.isManuallyResized ? Math.max(deploymentWidth, deployment.width || minHeight) : deploymentWidth;
  const height = data.isManuallyResized ? Math.max(calculatedHeight, deployment.height || minHeight) : calculatedHeight;

  return { width, height, laidOutPods };
};

/**
 * Calculates internal sub-tree layout for Deployment node and its child Pods using Yoga Flexbox Layout Engine.
 *
 * @param deployment - Parent Deployment canvas node.
 * @param pods - Array of child Pod canvas nodes.
 * @param yogaSync - Optional pre-loaded Yoga Layout engine instance.
 * @returns Object containing computed width, height, and array of laid out child Pod nodes with updated positions.
 */
export const calculateDeploymentLayoutWithYoga = (
  deployment: Node,
  pods: Node[],
  yogaSync?: YogaEngine | null
): { width: number; height: number; laidOutPods: Node[] } => {
  const yoga = yogaSync === null ? null : (yogaSync || getYogaInstanceSync());

  const data = (deployment.data as unknown as K8sNodeData) || ({} as K8sNodeData);
  const isReplicaSet = deployment.type === 'ReplicaSet';
  const mode = getPodLayoutMode(data);
  const isGrid = mode === 'grid';

  const bottomPadding = calculateBottomPadding(data);
  const paddingX = CONTAINER_HORIZONTAL_PADDING;
  const paddingY = isReplicaSet ? 30 : 48;

  const minWidth = isReplicaSet ? 180 : (POD_MIN_DIMENSIONS.width + paddingX * 2);
  const minHeight = isReplicaSet ? 100 : (POD_MIN_DIMENSIONS.height + paddingY + bottomPadding);

  const maxPodWidth = Math.max(0, ...pods.map(p => getPodLayoutWidth(p, data)));
  let deploymentWidth = Math.max(minWidth, maxPodWidth + paddingX * 2);

  if (data.isManuallyResized && deployment.width) {
    deploymentWidth = Math.max(deploymentWidth, deployment.width);
  }

  if (!yoga) {
    return calculateFallbackLayout({
      pods,
      paddingX,
      paddingY,
      bottomPadding,
      minHeight,
      deploymentWidth,
      data,
      deployment,
    });
  }

  const rootNode = yoga.Node.create();
  rootNode.setFlexDirection(isGrid ? yoga.FLEX_DIRECTION_ROW : yoga.FLEX_DIRECTION_COLUMN);
  rootNode.setPadding(yoga.EDGE_TOP, paddingY);
  rootNode.setPadding(yoga.EDGE_LEFT, paddingX);
  rootNode.setPadding(yoga.EDGE_RIGHT, paddingX);
  rootNode.setPadding(yoga.EDGE_BOTTOM, bottomPadding);
  rootNode.setWidth(deploymentWidth);

  if (isGrid) {
    rootNode.setFlexWrap(yoga.WRAP_WRAP);
    rootNode.setAlignItems(yoga.ALIGN_FLEX_START);
    rootNode.setGap(yoga.GUTTER_ALL, getPodSpacing());
  }

  pods.forEach((pod, idx) => {
    const isLastPod = idx === pods.length - 1;
    const podYogaNode = buildPodYogaSubTree(yoga, pod, idx, isLastPod, deployment, mode);
    rootNode.insertChild(podYogaNode, idx);
  });

  rootNode.calculateLayout(deploymentWidth, undefined, yoga.DIRECTION_LTR);

  const laidOutPods = pods.map((pod, idx) => {
    const podYogaNode = rootNode.getChild(idx);
    const left = podYogaNode.getComputedLeft();
    const top = podYogaNode.getComputedTop();
    const computedW = podYogaNode.getComputedWidth();
    const computedH = podYogaNode.getComputedHeight();

    const minSize = getPodMinimumSize((pod.data as unknown as K8sNodeData) || {}, data);

    const cleanStyle = { ...pod.style };
    delete (cleanStyle as any).height;

    return {
      ...pod,
      width: computedW,
      height: computedH,
      measured: { width: computedW, height: computedH },
      style: {
        ...cleanStyle,
        width: computedW,
        minHeight: Math.max(Number((pod.style as any)?.minHeight) || 0, minSize.height),
      },
      position: { x: left, y: top },
    };
  });

  let calculatedWidth = rootNode.getComputedWidth();
  let calculatedHeight = rootNode.getComputedHeight();

  rootNode.freeRecursive();

  if (data.isManuallyResized) {
    calculatedWidth = Math.max(calculatedWidth, deployment.width || minWidth);
    calculatedHeight = Math.max(calculatedHeight, deployment.height || minHeight);
  } else {
    calculatedWidth = Math.max(minWidth, calculatedWidth);
    calculatedHeight = Math.max(minHeight, calculatedHeight);
  }

  return {
    width: calculatedWidth,
    height: calculatedHeight,
    laidOutPods,
  };
};

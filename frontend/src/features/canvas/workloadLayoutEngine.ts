import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import {
  getPodMinimumSize,
  POD_MIN_DIMENSIONS,
} from '@/features/canvas/podSizing';
import { getPodSpacing } from '@/features/canvas/layoutHelpers';
import { getYogaInstanceSync, type YogaEngine } from './yogaEngine';
import {
  CONTAINER_HORIZONTAL_PADDING,
  getPodLayoutMode,
  getPodLayoutWidth,
} from './containerLayoutMetrics';
import { calculateFallbackLayout } from './workloadFallbackLayout';
import { buildPodYogaSubTree, calculateBottomPadding } from './workloadPodYoga';

export type { FallbackLayoutConfig } from './workloadFallbackLayout';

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

  const maxPodWidth = Math.max(0, ...pods.map((pod) => getPodLayoutWidth(pod, data)));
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

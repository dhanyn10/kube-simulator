import { Node } from '@xyflow/react';
import { K8sNodeData, PodLayoutMode } from '@/types';
import { getPodMinimumSize, POD_MIN_DIMENSIONS } from '@/features/canvas/podSizing';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

/** Horizontal gap preserved between a container card and its child Pod cards. */
export const CONTAINER_HORIZONTAL_PADDING = 24;

/** Workload cards that host child Pods and use the shared Yoga layout. */
export const WORKLOAD_POD_CONTAINERS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/** Resolves how child Pod cards are presented inside a workload card. */
export const getPodLayoutMode = (data: K8sNodeData = {} as K8sNodeData): PodLayoutMode =>
  data.podLayoutMode === 'grid' ? 'grid' : 'vertical';

/** Returns direct children of a container, accepting either `parentId` storage form. */
export const getContainerChildren = (nodes: Node[], containerId: string): Node[] =>
  [...getNodeGraphIndex(nodes).getChildren(containerId)];

/**
 * Resolves the rendered width of a Pod, including any manual resize override.
 */
export const getPodLayoutWidth = (pod: Node, parentData: K8sNodeData) => {
  const podData = (pod.data as unknown as K8sNodeData) || ({} as K8sNodeData);
  const minSize = getPodMinimumSize(podData, parentData);
  if (!podData.isManuallyResized) return minSize.width;
  return Math.max(pod.width || 0, pod.measured?.width || 0, minSize.width);
};

const getChildLayoutWidth = (pod: Node, parentData: K8sNodeData) => pod.type === 'Pod'
  ? getPodLayoutWidth(pod, parentData)
  : Math.max(pod.width || 0, pod.measured?.width || 0, 160);

const getPodRenderedHeight = (pod: Node) => Math.max(
  pod.height || 0,
  pod.measured?.height || 0,
  Number((pod.style as any)?.minHeight) || POD_MIN_DIMENSIONS.height
);

/**
 * Final bounds required to contain the currently laid-out child cards.
 */
export const getContainerBounds = (
  pods: Node[],
  parentData: K8sNodeData = {} as K8sNodeData
) => {
  const maxX = Math.max(0, ...pods.map(pod =>
    (pod.position.x || 0) + getChildLayoutWidth(pod, parentData)
  ));
  const maxY = Math.max(0, ...pods.map(pod =>
    (pod.position.y || 0) + getPodRenderedHeight(pod)
  ));
  return { width: maxX + CONTAINER_HORIZONTAL_PADDING, height: maxY + 40 };
};

/** Backwards-compatible alias for the authoritative container bounds. */
export const getContainerMinSize = getContainerBounds;

/**
 * Live resize floor. Grid layouts may wrap, so width is based on one column
 * while height still follows the currently laid-out rows.
 */
export const getContainerFloorSize = (
  pods: Node[],
  parentData: K8sNodeData = {} as K8sNodeData,
  mode: PodLayoutMode = 'vertical'
) => {
  const bounds = getContainerBounds(pods, parentData);
  if (mode !== 'grid' || pods.length === 0) return bounds;
  const widestPod = Math.max(0, ...pods.map(pod => getChildLayoutWidth(pod, parentData)));
  return {
    width: widestPod + CONTAINER_HORIZONTAL_PADDING * 2,
    height: bounds.height,
  };
};

import { Node } from '@xyflow/react';
import { K8sNodeData, PodLayoutMode } from '@/types';
import {
  getPodMinimumSize,
  getPodVisibleBadges,
  calculatePodBaseHeight,
  calculatePodContentHeight,
  calculatePodConfigMapVarsHeight,
} from '@/features/canvas/podSizing';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import { getPodSpacing } from '@/features/canvas/layoutHelpers';
import { buildAttachedContainerYogaNode } from './yogaAttachedNode';
import type { YogaEngine } from './yogaEngine';
import { getPodLayoutWidth } from './containerLayoutMetrics';

/**
 * Calculates bottom padding for Deployment container based on attached resource badges.
 */
export const calculateBottomPadding = (data: K8sNodeData): number => {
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
export const buildPodYogaSubTree = (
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

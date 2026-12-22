import { K8sNodeData } from '@/types';
import { calculatePodAttachedHeight } from '@/features/canvas/podSizing';
import type { YogaEngine } from './yogaEngine';

/**
 * Builds Yoga sub-tree for attached item badges (Roles, ConfigMaps, Secrets, ResourceLimits, HPAs) using DOM principles.
 */
export const buildAttachedContainerYogaNode = (
  yoga: YogaEngine,
  podData: K8sNodeData,
  podWidth: number
) => {
  const roles = podData.roles || [];
  const configMaps = podData.configMaps || [];
  const secrets = podData.secrets || [];
  const resourceLimits = podData.resourceLimits || [];
  const hpas = podData.hpas || [];
  const vpas = podData.vpas || [];
  const allAttachedItems = [...roles, ...configMaps, ...secrets, ...resourceLimits, ...hpas, ...vpas];

  if (allAttachedItems.length === 0) return null;

  const attachedHeight = calculatePodAttachedHeight(podData);
  const attachedContainerNode = yoga.Node.create();
  attachedContainerNode.setFlexDirection(yoga.FLEX_DIRECTION_ROW);
  attachedContainerNode.setFlexWrap(yoga.WRAP_WRAP);
  attachedContainerNode.setWidth(podWidth);
  attachedContainerNode.setGap(yoga.GUTTER_ALL, 6);
  attachedContainerNode.setMargin(yoga.EDGE_TOP, 8);
  attachedContainerNode.setMinHeight(attachedHeight);

  let badgeIndex = 0;
  for (const _item of allAttachedItems) {
    const itemNode = yoga.Node.create();
    itemNode.setWidth(28);
    itemNode.setHeight(28);
    attachedContainerNode.insertChild(itemNode, badgeIndex++);
  }

  return attachedContainerNode;
};

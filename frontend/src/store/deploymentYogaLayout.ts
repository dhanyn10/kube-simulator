import { Node } from '@xyflow/react';
import { loadYoga } from 'yoga-layout/load';
import { K8sNodeData, PodLayoutMode } from '@/types';
import { parseCPU, parseMemory } from '@/lib/utils';
import {
  getPodMinimumSize,
  getPodVisibleBadges,
  calculatePodBaseHeight,
  calculatePodContentHeight,
  calculatePodAttachedHeight,
  calculatePodConfigMapVarsHeight,
  POD_MIN_DIMENSIONS
} from '@/lib/podSizing';
import { getPodReplicaInfo } from '@/lib/podReplicaHelpers';
import { getPodSpacing } from './layoutHelpers';

/** Cached Yoga layout engine type used for deployment pod layout. */
export type YogaEngine = Awaited<ReturnType<typeof loadYoga>>;

let cachedYogaInstance: YogaEngine | null = null;

try {
  cachedYogaInstance = await loadYoga();
} catch {
  cachedYogaInstance = null;
}

/**
 * Returns the currently cached Yoga Layout engine instance.
 *
 * @returns Promise resolving to the cached Yoga Layout engine instance.
 */
export const getYogaEngine = async (): Promise<YogaEngine> => {
  if (cachedYogaInstance) {
    return cachedYogaInstance;
  }
  cachedYogaInstance = await loadYoga();
  return cachedYogaInstance;
};

/**
 * Resets the cached Yoga instance (for test coverage).
 */
export const _resetCachedYogaEngineForTesting = () => {
  cachedYogaInstance = null;
};

/**
 * Returns the currently cached Yoga Layout engine instance synchronously if available.
 *
 * @returns Cached Yoga instance or null if not yet initialized.
 */
export const getYogaInstanceSync = (): YogaEngine | null => {
  return cachedYogaInstance;
};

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

const calculateResourceLimitContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 92;
  try {
    const cpuReq = parseCPU(data.cpuRequest || '500m');
    const cpuLim = parseCPU(data.cpuLimit || '1000m');
    const memReq = parseMemory(data.memoryRequest || '256Mi');
    const memLim = parseMemory(data.memoryLimit || '512Mi');
    if (cpuReq > cpuLim || memReq > memLim) {
      height += 24;
    }
  } catch {
    // fallback gracefully
  }
  return height;
};

const calculateHpaContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 0;
  if (data.displaySettings?.replicas !== false) height += 38;
  if (data.displaySettings?.targetMemory !== false) height += 34;
  if (data.displaySettings?.targetCPU !== false) height += 80;
  return height;
};

const calculateRoleContentHeight = (data: Partial<K8sNodeData>): number => {
  const rules = data.rules || [];
  if (data.displaySettings?.rules !== false && rules.length > 0) {
    const displayedRules = Math.min(rules.length, 2);
    const overflowHeight = rules.length > 2 ? 18 : 0;
    return 24 + displayedRules * 38 + overflowHeight;
  }
  return 0;
};

const calculateConfigMapContentHeight = (data: Partial<K8sNodeData>): number => {
  const configData = data.configData || [];
  if (data.displaySettings?.data !== false && configData.length > 0) {
    const displayedItems = Math.min(configData.length, 3);
    const overflowHeight = configData.length > 3 ? 18 : 0;
    return 24 + displayedItems * 18 + overflowHeight;
  }
  return 0;
};

const calculateSecretContentHeight = (data: Partial<K8sNodeData>): number => {
  const secretItems = ((data as any).secretData && (data as any).secretData.length > 0)
    ? (data as any).secretData
    : (data.configData || []);
  if (data.displaySettings?.data !== false && secretItems.length > 0) {
    const displayedItems = Math.min(secretItems.length, 3);
    const overflowHeight = secretItems.length > 3 ? 18 : 0;
    return 24 + displayedItems * 18 + overflowHeight;
  }
  return 0;
};

const calculatePvcContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 58;
  if (data.displaySettings?.storageClass !== false && data.storageClass) {
    height += 28;
  }
  return height;
};

const calculateServiceContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 0;
  if (data.displaySettings?.serviceType !== false) height += 18;
  if (data.displaySettings?.port !== false) height += 18;
  if (data.displaySettings?.targetPort !== false) height += 18;
  const serviceType = data.serviceType || 'ClusterIP';
  const isNodePortOrLb = serviceType === 'NodePort' || serviceType === 'LoadBalancer';
  if (isNodePortOrLb && data.nodePort) height += 18;
  if (data.displaySettings?.selector !== false) height += 40;
  return height;
};

const calculateIngressContentHeight = (data: Partial<K8sNodeData>): number => {
  const ingressPathCount =
    data.displaySettings?.path !== false && Array.isArray(data.ingressPaths)
      ? data.ingressPaths.length
      : 0;
  return ingressPathCount > 1 ? (ingressPathCount - 1) * 16 : 0;
};

/**
 * Calculates extra content height for a specific node type based on internal fields and display settings.
 */
export const calculateCardContentExtraHeight = (nodeType: string, data: K8sNodeData): number => {
  switch (nodeType) {
    case 'ResourceLimit':
      return calculateResourceLimitContentHeight(data);
    case 'HPA':
      return calculateHpaContentHeight(data);
    case 'VPA':
      return 44;
    case 'Role':
      return calculateRoleContentHeight(data);
    case 'ConfigMap':
      return calculateConfigMapContentHeight(data);
    case 'Secret':
      return calculateSecretContentHeight(data);
    case 'PVC':
      return calculatePvcContentHeight(data);
    case 'Service':
      return calculateServiceContentHeight(data);
    case 'Ingress':
      return calculateIngressContentHeight(data);
    default:
      return 0;
  }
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
  const yoga = yogaSync === null ? null : (yogaSync || cachedYogaInstance);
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
 * Builds Yoga sub-tree for attached item badges (Roles, ConfigMaps, Secrets, ResourceLimits, HPAs) using DOM principles.
 */
const buildAttachedContainerYogaNode = (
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

/** Horizontal gap preserved between a container card and its child Pod cards. */
export const CONTAINER_HORIZONTAL_PADDING = 24;

/** Workload cards that host child Pods and use the shared Yoga layout. */
export const WORKLOAD_POD_CONTAINERS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/** Resolves how child Pod cards are presented inside a workload card. */
export const getPodLayoutMode = (data: K8sNodeData = {} as K8sNodeData): PodLayoutMode =>
  data.podLayoutMode === 'grid' ? 'grid' : 'vertical';

/** Returns direct children of a container, accepting either `parentId` storage form. */
export const getContainerChildren = (nodes: Node[], containerId: string) => nodes.filter(node =>
  (node.parentId ?? (node.data as any)?.parentId) === containerId
);

/**
 * Resolves the rendered width of a Pod, including any manual resize override.
 */
const getPodLayoutWidth = (pod: Node, parentData: K8sNodeData) => {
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
        y: rowTops[Math.floor(idx / columns)] ?? paddingY,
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
    const lastRowTop = rowTops[lastRowIndex] ?? paddingY;
    const lastRowHeight = rowHeights[lastRowIndex] ?? 0;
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
  const yoga = yogaSync === null ? null : (yogaSync || cachedYogaInstance);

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

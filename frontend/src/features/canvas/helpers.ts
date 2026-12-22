import { Node } from '@xyflow/react';
import { getWorkerForIndex } from '@/features/simulation/workerNodeHelpers';
import { K8sNodeData } from '@/types';
import { EMPTY_ATTACHED_RESOURCE_PATCH } from '@/features/workload/attachedResources';
import { getReplicaThresholds } from '@/features/canvas/layoutHelpers';
import { getPodMinimumSize } from '@/features/canvas/podSizing';
import { generateRandomHash, formatPodName } from '@/lib/utils';
import {
  calculateDeploymentLayoutWithYoga,
  getContainerBounds,
  getContainerChildren,
  getPodLayoutMode,
  WORKLOAD_POD_CONTAINERS,
} from './deploymentYogaLayout';

/**
 * Safely extracts typed Kubernetes node data from a React Flow node.
 *
 * @param node - The React Flow node instance.
 * @returns The typed `K8sNodeData` object, or an empty object if `node.data` is missing.
 */
export const getNodeData = (node: Node): K8sNodeData => {
  return (node.data as unknown as K8sNodeData) || ({} as K8sNodeData);
};

/**
 * Checks whether a child Kubernetes resource type is allowed to be nested inside a given parent container type.
 *
 * @param parentType - The node type of the parent container (e.g. `'Namespace'`, `'Deployment'`, `'StatefulSet'`).
 * @param childType - The node type of the child resource being dropped or attached.
 * @param _childData - Optional node data payload for the child resource.
 * @returns `true` if the parent-child relationship is permitted, `false` otherwise.
 */
export const isAllowed = (parentType: string, childType: string, _childData?: Record<string, any>): boolean => {
  if (parentType === 'Deployment' || parentType === 'StatefulSet') return childType === 'Pod';
  if (parentType === 'Namespace') {
    return ['Pod', 'Deployment', 'StatefulSet', 'Service', 'Internet', 'Ingress', 'HPA', 'VPA', 'Role'].includes(childType);
  }
  return false;
};

/** Returns the absolute canvas position of a node, including parent offsets. */
export const getAbsPos = (
  nodeId: string,
  currentNodes: Node[],
  draggedNode?: Node,
  nodeMap?: Map<string, Node>
): { x: number; y: number } => {
  let n: Node | undefined;
  if (draggedNode?.id === nodeId) {
    n = draggedNode;
  } else if (nodeMap) {
    n = nodeMap.get(nodeId);
  } else {
    n = currentNodes.find((i) => i.id === nodeId);
  }
  if (!n?.position) return { x: 0, y: 0 };
  if (!n.parentId) return n.position;
  const pAbs = getAbsPos(n.parentId, currentNodes, draggedNode, nodeMap);
  return { x: n.position.x + pAbs.x, y: n.position.y + pAbs.y };
};


/** Sorts nodes into a stable parent-before-child order for rendering. */
export const sortNodes = (nodes: Node[]): Node[] => {
  const priority: Record<string, number> = {
    Namespace: 0,
    Deployment: 1,
    StatefulSet: 1,
    ReplicaSet: 1,
    Pod: 2,
    Service: 3,
    Internet: 3,
    Ingress: 3,
    HPA: 3,
    VPA: 3,
  };

  return [...nodes].sort((a, b) => {
    const aPrio = priority[a.type || ''] ?? 5;
    const bPrio = priority[b.type || ''] ?? 5;
    return aPrio - bPrio;
  });
};

const selectValue = <T>(templateVal: T | undefined, deployVal: T | undefined, fallbackVal?: T): T | undefined => {
  if (templateVal !== undefined && templateVal !== null) {
    return templateVal;
  }
  if (deployVal !== undefined && deployVal !== null) {
    return deployVal;
  }
  return fallbackVal;
};

// Helper to extract common pod data from deployment or template
const getCommonPodData = (deployment: Node, currentPods: Node[], dataTemplate?: Node) => {
  const templatePod = dataTemplate || currentPods[0];
  const d = deployment.data as unknown as K8sNodeData;
  const t = templatePod?.data as unknown as K8sNodeData | undefined;

  const displaySettings = dataTemplate ? dataTemplate.data.displaySettings : (d?.displaySettings ?? t?.displaySettings);

  return {
    image: selectValue(t?.image, d.image),
    webserver: selectValue(t?.webserver, d.webserver, 'none'),
    runtime: selectValue(t?.runtime, d.runtime, 'none'),
    framework: selectValue(t?.framework, d.framework),
    status: selectValue(t?.status, d.status, 'pending'),
    label: selectValue(t?.label, d.label, 'new-app-pod'),
    isAutoNamed: selectValue(t?.isAutoNamed, d.isAutoNamed, true),
    cpuLimit: selectValue(t?.cpuLimit, d.cpuLimit),
    memoryLimit: selectValue(t?.memoryLimit, d.memoryLimit),
    cpuRequest: selectValue(t?.cpuRequest, d.cpuRequest),
    memoryRequest: selectValue(t?.memoryRequest, d.memoryRequest),
    displaySettings,
    ...EMPTY_ATTACHED_RESOURCE_PATCH,
  };
};

interface PodNodeParams {
  replicas: number;
  totalReplicas: number;
  deploymentId: string;
  podName: string;
  baseName: string;
  podHash: string;
  replicaSuffix: string;
  replicaSuffixes?: string[];
}

// Helper to update an existing pod node
const updatePodNode = (
  existingPod: Node,
  commonData: any,
  params: PodNodeParams,
  parentData?: Partial<K8sNodeData>
): Node => {
  const { replicas, totalReplicas, deploymentId, podName, baseName, podHash, replicaSuffix, replicaSuffixes } = params;
  const minSize = getPodMinimumSize({ ...existingPod.data, ...commonData, replicas }, parentData);
  const width = existingPod.data?.isManuallyResized
    ? Math.max(existingPod.width || 0, existingPod.measured?.width || 0, minSize.width)
    : minSize.width;
  const minHeight = existingPod.data?.isManuallyResized
    ? Math.max(existingPod.height || 0, existingPod.measured?.height || 0, minSize.height)
    : minSize.height;

  return {
    ...existingPod,
    parentId: deploymentId,
    width,
    height: existingPod.height || minHeight,
    style: { width, minHeight },
    measured: existingPod.measured || { width, height: minHeight },
    extent: 'parent',
    data: { 
      ...existingPod.data, 
      ...commonData, 
      parentId: deploymentId,
      baseName,
      podHash,
      replicaSuffix,
      replicaSuffixes,
      label: podName,
      replicas, 
      parentReplicas: totalReplicas 
    }
  };
};

// Helper to create a new pod node
const createPodNode = (
  commonData: any,
  params: PodNodeParams,
  parentData?: Partial<K8sNodeData>
): Node => {
  const { replicas, totalReplicas, deploymentId, podName, baseName, podHash, replicaSuffix, replicaSuffixes } = params;
  const id = `pod-${crypto.randomUUID().split('-')[0]}`;
  const minSize = getPodMinimumSize({ ...commonData, replicas }, parentData);
  return {
    id,
    type: 'Pod',
    position: { x: 0, y: 0 },
    parentId: deploymentId,
    width: minSize.width,
    height: minSize.height,
    style: { width: minSize.width, minHeight: minSize.height },
    measured: { width: minSize.width, height: minSize.height },
    extent: 'parent',
    data: {
      type: 'Pod',
      parentId: deploymentId,
      replicas,
      parentReplicas: totalReplicas,
      ...commonData,
      baseName,
      podHash,
      replicaSuffix,
      replicaSuffixes,
      label: podName,
      onDelete: () => {},
      onRename: () => {},
    }
  };
};

const resolveGroupPodHash = (
  isStatefulSet: boolean,
  data: Partial<K8sNodeData>,
  currentPods: Node[],
  forceRandomize: boolean
): string => {
  if (isStatefulSet) return '';
  if (forceRandomize) return generateRandomHash(5);
  const existingHash = (data.podHash as string) || (currentPods[0]?.data?.podHash as string);
  return existingHash || generateRandomHash(5);
};

interface ReplicaSuffixInfo {
  replicaSuffix: string;
  replicaSuffixes?: string[];
  nextOrdinal: number;
}

const resolveReplicaGroupSuffixes = (
  replicas: number,
  existingPod: Node | undefined,
  forceRandomize: boolean
): { replicaSuffix: string; replicaSuffixes: string[] } => {
  const existingList = (existingPod?.data?.replicaSuffixes as string[]) || [];
  const replicaSuffixes: string[] = [];
  for (let r = 0; r < replicas; r++) {
    if (!forceRandomize && existingList[r]) {
      replicaSuffixes.push(existingList[r]);
    } else {
      replicaSuffixes.push(generateRandomHash(5));
    }
  }
  return { replicaSuffix: replicaSuffixes[0], replicaSuffixes };
};

const resolvePodSuffixInfo = (
  isStatefulSet: boolean,
  replicas: number,
  existingPod: Node | undefined,
  currentOrdinal: number,
  forceRandomize: boolean
): ReplicaSuffixInfo => {
  if (isStatefulSet) {
    return {
      replicaSuffix: String(currentOrdinal),
      nextOrdinal: currentOrdinal + replicas,
    };
  }

  if (replicas === 1) {
    const existingSuffix = existingPod?.data?.replicaSuffix as string;
    const replicaSuffix = !forceRandomize && existingSuffix ? existingSuffix : generateRandomHash(5);
    return { replicaSuffix, nextOrdinal: currentOrdinal };
  }

  const { replicaSuffix, replicaSuffixes } = resolveReplicaGroupSuffixes(replicas, existingPod, forceRandomize);
  return {
    replicaSuffix,
    replicaSuffixes,
    nextOrdinal: currentOrdinal,
  };
};

/**
 * Synchronizes child pod nodes within a Deployment controller based on replica count thresholds
 * and agile randomization rules. Generates group pod hashes and per-replica unique suffixes.
 *
 * @param deployment - Parent Deployment canvas node.
 * @param currentPods - Array of existing child Pod canvas nodes belonging to this deployment.
 * @param dataTemplate - Optional template Pod node to copy configuration settings from.
 * @param forceRandomize - Flag indicating whether group and replica hash suffixes should be re-randomized.
 * @returns Array of synchronized child Pod canvas nodes.
 */
export const syncPodsInDeployment = (
  deployment: Node,
  currentPods: Node[],
  dataTemplate?: Node,
  forceRandomize = false
): Node[] => {
  const data = deployment.data as unknown as K8sNodeData;
  const totalReplicas = data.replicas || 0;
  const targetPodReplicas = getReplicaThresholds(totalReplicas);
  const commonData = getCommonPodData(deployment, currentPods, dataTemplate);

  const baseName = (data.label as string) || commonData.label || 'pod';
  const isStatefulSet = deployment.type === 'StatefulSet' || data.workloadType === 'StatefulSet';

  // Step 1: Generate or preserve a single 5-character group podHash for Deployment or empty for StatefulSet
  const groupPodHash = resolveGroupPodHash(isStatefulSet, data, currentPods, forceRandomize);
  data.podHash = groupPodHash;

  // Step 2: Iterate over target pod replica groups and assign unique per-pod replica suffixes or ordinal indices
  let currentOrdinal = 0;
  return targetPodReplicas.map((replicas, index) => {
    const existingPod = currentPods[index];
    const { replicaSuffix, replicaSuffixes, nextOrdinal } = resolvePodSuffixInfo(
      isStatefulSet,
      replicas,
      existingPod,
      currentOrdinal,
      forceRandomize
    );
    currentOrdinal = nextOrdinal;

    const podName = isStatefulSet
      ? `${baseName}-${replicaSuffix}`
      : formatPodName(baseName, groupPodHash, replicaSuffix, totalReplicas);

    const params: PodNodeParams = {
      replicas,
      totalReplicas,
      deploymentId: deployment.id,
      podName,
      baseName,
      podHash: groupPodHash,
      replicaSuffix,
      replicaSuffixes,
    };

    const podDataWithWorkloadType = {
      ...commonData,
      restartPolicy: 'Always',
      workloadType: isStatefulSet ? 'StatefulSet' : 'Deployment'
    };

    const parentData = deployment.data as unknown as K8sNodeData;
    const syncedPod = existingPod
      ? updatePodNode(existingPod, podDataWithWorkloadType, params, parentData)
      : createPodNode(podDataWithWorkloadType, params, parentData);
    // Spread replicas across simulated worker nodes (round-robin) unless explicitly pinned
    if (!syncedPod.data.assignedNode) {
      syncedPod.data = { ...syncedPod.data, assignedNode: getWorkerForIndex(index) };
    }
    return syncedPod;
  });
};

/**
 * Positions the child Pods of a workload card with the Yoga flexbox engine.
 *
 * @param deployment - Parent workload node whose width/config drives the layout.
 * @param pods - Child Pod nodes belonging to that workload.
 * @returns New Pod node objects carrying the computed positions and sizes.
 */
export const layoutPodsInDeployment = (deployment: Node, pods: Node[]): Node[] => {
  const { laidOutPods } = calculateDeploymentLayoutWithYoga(deployment, pods);
  return laidOutPods;
};

/**
 * Snaps a workload card to the exact width taken by its Pod columns:
 * outer padding + Pod widths + gaps. The card keeps the column count that
 * currently fits, but drops any leftover width that is not used by a column.
 *
 * Grid cards always fit; vertical cards only fit when `force` is set (layout
 * mode toggles), so a deliberately widened vertical card keeps its width while
 * it is being resized.
 *
 * @param nodes Array of canvas nodes
 * @param containerId Workload container node ID
 * @param force Fit vertical cards too, not just grid cards
 * @returns Reconciled array of canvas nodes
 */
export const fitWorkloadCardToPods = (nodes: Node[], containerId: string, force = false): Node[] => {
  const container = nodes.find(n => n.id === containerId);
  if (!container?.type || !WORKLOAD_POD_CONTAINERS.has(container.type)) return nodes;

  const data = getNodeData(container);
  if (!force && getPodLayoutMode(data) !== 'grid') return nodes;

  const pods = getContainerChildren(nodes, containerId);
  if (pods.length === 0) return nodes;

  const currentWidth = container.width || container.measured?.width || 0;

  // Lay the Pods out with the width the card currently has to learn its columns.
  const laidOut = layoutPodsInDeployment({
    ...container,
    width: currentWidth,
    data: { ...data, isManuallyResized: true },
  }, pods);
  const fittedWidth = Math.max(1, Math.ceil(getContainerBounds(laidOut, data).width));
  if (Math.abs(fittedWidth - currentWidth) < 1) return nodes;

  // Re-layout at the fitted width so the Pod positions match the snapped card.
  const fittedContainer: Node = {
    ...container,
    width: fittedWidth,
    measured: { ...container.measured, width: fittedWidth },
    style: { ...container.style, width: fittedWidth },
    data: { ...(container.data as object), isManuallyResized: true },
  };
  const fittedPods = layoutPodsInDeployment(fittedContainer, pods);

  return nodes.map(n => {
    if (n.id === containerId) return fittedContainer;
    return fittedPods.find(p => p.id === n.id) || n;
  });
};


/** Reads the measured DOM size of a rendered React Flow node. */
export const getDomMeasuredNodeSize = (nodeId: string | undefined): { width: number; height: number } => {
  if (!nodeId || globalThis.document === undefined) {
    return { width: 0, height: 0 };
  }
  const el = globalThis.document.querySelector(`.react-flow__node[data-id="${nodeId}"]`) as HTMLElement | null;
  if (!el) return { width: 0, height: 0 };
  const child = el.firstElementChild as HTMLElement | null;
  const target = child || el;
  return {
    width: Math.max(target.offsetWidth || 0, el.offsetWidth || 0),
    height: Math.max(target.offsetHeight || 0, el.offsetHeight || 0),
  };
};

const getServiceDefaultSize = (node: Node): { w: number; h: number } => {
  const isLbOrNodePort = node.data?.serviceType === 'LoadBalancer' || node.data?.serviceType === 'NodePort';
  const rawH = Math.max(node.height || 0, node.measured?.height || 0, Number(node.style?.height) || 0);
  if (rawH > 0 && rawH !== 88) {
    return { w: 150, h: rawH };
  }
  return { w: 150, h: isLbOrNodePort ? 200 : 180 };
};

/** Resolves the effective size of a node from measured, stored, and fallback values. */
export const getEffectiveSize = (node: Node) => {
  const domSize = getDomMeasuredNodeSize(node.id);
  const styleW = Number(node.style?.width) || 0;
  const styleH = Number(node.style?.height) || 0;

  if (node.type === 'Pod') {
    const minSize = getPodMinimumSize(node.data);
    return {
      width: Math.max(node.width || 0, node.measured?.width || 0, styleW, domSize.width, minSize.width),
      height: Math.max(node.height || 0, node.measured?.height || 0, styleH, domSize.height, minSize.height)
    };
  }
  const getDefaultSize = (type: string | undefined) => {
    if (type === 'Deployment' || type === 'StatefulSet' || type === 'ReplicaSet') return { w: 320, h: 160 };
    if (type === 'Namespace') return { w: 600, h: 400 };
    if (type === 'Service') return getServiceDefaultSize(node);
    if (type === 'ResourceLimit') return { w: 168, h: 176 };
    if (type === 'HPA') return { w: 168, h: 236 };
    if (type === 'VPA') return { w: 168, h: 180 };
    if (type === 'Role') return { w: 168, h: 180 };
    if (type === 'PVC') return { w: 168, h: 146 };
    return { w: 160, h: 80 };
  };

  const { w: defaultW, h: defaultH } = getDefaultSize(node.type);
  return {
    width: Math.max(node.width || 0, node.measured?.width || 0, styleW, domSize.width, defaultW),
    height: Math.max(node.height || 0, node.measured?.height || 0, styleH, domSize.height, defaultH)
  };
};

// Helper to get bounding box info for collision resolution
const getBoundingBox = (node: Node) => {
  const size = getEffectiveSize(node);
  return {
    x: node.position.x,
    y: node.position.y,
    w: size.width,
    h: size.height,
    centerX: node.position.x + size.width / 2,
    centerY: node.position.y + size.height / 2
  };
};

const getCrossAxisProps = (axis: 'x' | 'y') => {
  return axis === 'x'
    ? ({ cross: 'y', centerKey: 'centerY', sizeKey: 'h' } as const)
    : ({ cross: 'x', centerKey: 'centerX', sizeKey: 'w' } as const);
};

// Helper to apply overlap resolution for a specific axis
const applyOverlapResolution = (
  nodeA: Node,
  nodeB: Node,
  bounds: { a: any; b: any },
  axis: 'x' | 'y',
  dist: number,
  fixedNodeId?: string,
  padding = 32
) => {
  const isX = axis === 'x';
  const sizeA = isX ? bounds.a.w : bounds.a.h;
  const sizeB = isX ? bounds.b.w : bounds.b.h;
  const overlapDist = (sizeA + sizeB) / 2 + padding - Math.abs(dist);
  const dir = dist >= 0 ? 1 : -1;

  const { cross, centerKey, sizeKey } = getCrossAxisProps(axis);

  if (nodeA.id === fixedNodeId) {
    nodeB.position[axis] += overlapDist * dir;
    nodeB.position[cross] = bounds.a[centerKey] - bounds.b[sizeKey] / 2;
  } else if (nodeB.id === fixedNodeId) {
    nodeA.position[axis] -= overlapDist * dir;
    nodeA.position[cross] = bounds.b[centerKey] - bounds.a[sizeKey] / 2;
  } else {
    nodeA.position[axis] -= (overlapDist / 2) * dir;
    nodeB.position[axis] += (overlapDist / 2) * dir;
    const midCross = (bounds.a[centerKey] + bounds.b[centerKey]) / 2;
    nodeA.position[cross] = midCross - bounds.a[sizeKey] / 2;
    nodeB.position[cross] = midCross - bounds.b[sizeKey] / 2;
  }
};

const resolvePairOverlap = (nodeA: Node, nodeB: Node, fixedNodeId?: string, padding = 32): boolean => {
  const bA = getBoundingBox(nodeA);
  const bB = getBoundingBox(nodeB);

  const isOverlapping = bA.x < bB.x + bB.w + padding && bA.x + bA.w + padding > bB.x && 
                        bA.y < bB.y + bB.h + padding && bA.y + bA.h + padding > bB.y;
  if (!isOverlapping) return false;

  const dx = bB.centerX - bA.centerX;
  const dy = bB.centerY - bA.centerY;

  if (Math.abs(dx) > Math.abs(dy)) {
    applyOverlapResolution(nodeA, nodeB, { a: bA, b: bB }, 'x', dx, fixedNodeId, padding);
  } else {
    applyOverlapResolution(nodeA, nodeB, { a: bA, b: bB }, 'y', dy, fixedNodeId, padding);
  }
  return true;
};

// Helper to group nodes by their parent ID
const groupNodesByParent = (nodes: Node[]) => {
  const groups = new Map<string | undefined, string[]>();
  nodes.forEach(n => {
    const p = n.parentId;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p)!.push(n.id);
  });
  return groups;
};

// Helper to resolve collisions between siblings within a single group
const resolveCollisionsInGroup = (siblingIds: string[], nextNodes: Node[], padding: number, fixedNodeId?: string): boolean => {
  let detected = false;
  for (let i = 0; i < siblingIds.length; i++) {
    for (let j = i + 1; j < siblingIds.length; j++) {
      const nodeA = nextNodes.find(n => n.id === siblingIds[i])!;
      const nodeB = nextNodes.find(n => n.id === siblingIds[j])!;
      if (resolvePairOverlap(nodeA, nodeB, fixedNodeId, padding)) {
        detected = true;
      }
    }
  }
  return detected;
};

// Helper to perform a single iteration of global collision resolution
const performCollisionIteration = (nextNodes: Node[], padding: number, fixedNodeId?: string): boolean => {
  let anyCollision = false;
  const groups = groupNodesByParent(nextNodes);

  for (const [parentId, siblingIds] of groups.entries()) {
    const parentNode = parentId ? nextNodes.find(n => n.id === parentId) : null;
    // Skip containers that manage their own internal layout (Pods in Deployments)
    if (parentNode?.type === 'Deployment' || parentNode?.type === 'StatefulSet' || parentNode?.type === 'ReplicaSet' || parentNode?.type === 'PodGroup') continue;

    if (resolveCollisionsInGroup(siblingIds, nextNodes, padding, fixedNodeId)) {
      anyCollision = true;
    }
  }
  return anyCollision;
};

/** Nudges overlapping nodes apart while keeping the given node fixed. */
export const resolveGlobalCollisions = (nodes: Node[], fixedNodeId?: string, iterations = 3): Node[] => {
  let nextNodes = nodes.map(n => ({ ...n, position: { ...n.position } }));
  const PADDING = 32;

  for (let iter = 0; iter < iterations; iter++) {
    if (!performCollisionIteration(nextNodes, PADDING, fixedNodeId)) break;
  }
  return nextNodes;
};

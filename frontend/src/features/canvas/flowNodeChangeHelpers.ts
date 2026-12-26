import type { Node, NodeChange } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import type { K8sResourceLimitItem } from '@/types';
import { isNodeAccessForbidden } from '@/features/iam/rbacNodeHelpers';
import { hasUsableHpaResources } from '@/domain/k8s/resourceLimitHelpers';
import { syncDeployment, syncContainerSize, isChildPodOf } from '@/store/nodeHelpers';

const WORKLOAD_CONTROLLERS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const collectGroupMemberMoves = (
  groupId: string,
  draggedNodeId: string,
  offsetX: number,
  offsetY: number,
  nodes: Node[],
  changeIds: Set<string>
): NodeChange[] => {
  const moves: NodeChange[] = [];
  for (const other of nodes) {
    if (other.data?.groupId === groupId && other.id !== draggedNodeId && !changeIds.has(other.id)) {
      moves.push({
        id: other.id,
        type: 'position',
        position: {
          x: other.position.x + offsetX,
          y: other.position.y + offsetY,
        },
      });
    }
  }
  return moves;
};

export const getGroupDragExtraChanges = (changes: NodeChange[], nodes: Node[]): NodeChange[] => {
  const extraChanges: NodeChange[] = [];
  const processedGroupIds = new Set<string>();
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const changeIds = new Set(changes.filter((change) => change.type === 'position').map((change) => change.id));

  for (const change of changes) {
    if (change.type !== 'position' || !change.position) continue;
    const node = nodeMap.get(change.id);
    const groupId = node?.data?.groupId as string;
    if (!groupId || processedGroupIds.has(groupId)) continue;

    const offsetX = change.position.x - node.position.x;
    const offsetY = change.position.y - node.position.y;
    if (offsetX === 0 && offsetY === 0) continue;

    processedGroupIds.add(groupId);
    extraChanges.push(...collectGroupMemberMoves(groupId, node.id, offsetX, offsetY, nodes, changeIds));
  }
  return extraChanges;
};

const rerouteChildPodConnection = (
  podNode: Node | undefined,
  nodes: Node[]
): Node | undefined => {
  if (podNode?.type === 'Pod' && (podNode.parentId || podNode.data?.parentId)) {
    const parentId = String(podNode.parentId || podNode.data?.parentId);
    return nodes.find((node) => node.id === parentId && (node.type === 'Deployment' || node.type === 'StatefulSet' || node.type === 'ReplicaSet'));
  }
  return undefined;
};

export const checkHpaPrerequisite = (
  sourceNode: Node | undefined,
  targetNode: Node | undefined,
  addLog: (level: string, message: string, component: string) => void,
  savedResourceLimits: K8sResourceLimitItem[] = []
): boolean => {
  const targetTypes = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);
  const isHpaConnection =
    (sourceNode?.type === 'HPA' && targetTypes.has(targetNode?.type || '')) ||
    (targetNode?.type === 'HPA' && targetTypes.has(sourceNode?.type || ''));

  if (!isHpaConnection) return true;

  const workloadNode = sourceNode?.type === 'HPA' ? targetNode : sourceNode;
  const hpaNode = sourceNode?.type === 'HPA' ? sourceNode : targetNode;
  const hasResources = hasUsableHpaResources(
    workloadNode?.data,
    savedResourceLimits,
    hpaNode?.data ? [hpaNode.data as { targetCPU?: number; targetMemory?: number }] : []
  );
  if (!hasResources) {
    addLog(
      'error',
      `[HPA Prerequisite] Cannot connect HPA to ${workloadNode?.data?.label || workloadNode?.id}. Required resource requests are missing on the target workload.`,
      'UI'
    );
    return false;
  }
  return true;
};

export const filterAllowedNodeChanges = (
  changes: NodeChange[],
  nodes: Node[],
  activeIdentity: string,
  iamUsers: any[]
): NodeChange[] => {
  return changes.filter((change) => {
    if (change.type !== 'position' || !change.id) return true;
    const targetNode = nodes.find((node) => node.id === change.id);
    if (!targetNode) return true;
    return !isNodeAccessForbidden(activeIdentity, iamUsers, targetNode.type, targetNode.data, nodes);
  });
};

export const syncNodeDimensionsOnChange = (allowedChanges: NodeChange[], nextNodes: Node[]): Node[] => {
  const dimensionChanges = allowedChanges.filter((change) => change.type === 'dimensions' && (change as any).dimensions);
  if (dimensionChanges.length === 0) return nextNodes;

  return nextNodes.map((node) => {
    const dimChange = dimensionChanges.find((change) => (change as any).id === node.id && (change as any).dimensions) as any;
    if (
      dimChange?.dimensions &&
      !node.data?.isManuallyResized &&
      !['Namespace', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(node.type || '')
    ) {
      const { width, height } = dimChange.dimensions;
      if (width > 0 && height > 0) {
        return {
          ...node,
          width,
          height,
          measured: { width, height },
        };
      }
    }
    return node;
  });
};

/**
 * NodeResizer reports its dragged dimensions through `onNodesChange`, which would
 * otherwise overwrite the authoritative workload card size chosen by the resize
 * handler (including an intentional snap-back). Re-apply the stored size instead.
 */
export const applyWorkloadDimensionOverrides = (changes: NodeChange[], nodes: Node[]): NodeChange[] => {
  return changes.map((change) => {
    if (change.type !== 'dimensions' || !change.id || change.resizing === undefined) return change;
    const targetNode = nodes.find((node) => node.id === change.id);
    if (!targetNode?.type || !WORKLOAD_CONTROLLERS.has(targetNode.type)) return change;
    const width = targetNode.width ?? targetNode.measured?.width ?? change.dimensions?.width;
    const height = targetNode.height ?? targetNode.measured?.height ?? change.dimensions?.height;
    if (width === undefined || height === undefined) return change;
    return { ...change, dimensions: { width, height } };
  });
};

export const syncParentContainersOnDimensionChange = (
  allowedChanges: NodeChange[],
  nextNodes: Node[],
  get: () => FlowState
): Node[] => {
  const hasDimensionChanges = allowedChanges.some((change) => change.type === 'dimensions');
  if (!hasDimensionChanges) return nextNodes;

  const parentIds = new Set<string>();
  for (const change of allowedChanges) {
    if (change.type === 'dimensions' && change.id) {
      const node = nextNodes.find((candidateNode) => candidateNode.id === change.id);
      if (node?.parentId) parentIds.add(node.parentId);
    }
  }
  if (parentIds.size === 0) return nextNodes;

  let containerSyncedNodes = nextNodes;
  for (const parentId of parentIds) {
    const parent = containerSyncedNodes.find((node) => node.id === parentId);
    const isController = Boolean(parent?.type && WORKLOAD_CONTROLLERS.has(parent.type));
    if (isController && parent) {
      const { updatedDeployment, laidOut } = syncDeployment(parent, containerSyncedNodes, 0, get);
      const others = containerSyncedNodes.filter((node) => node.id !== parent.id && !isChildPodOf(node, parent.id));
      containerSyncedNodes = [...others, updatedDeployment, ...laidOut];
    } else {
      containerSyncedNodes = syncContainerSize(parentId, containerSyncedNodes);
    }
  }
  return containerSyncedNodes;
};

export const rerouteConnectionEndpoints = (
  initialSourceId: string,
  initialTargetId: string,
  nodes: Node[]
): { sourceId: string; targetId: string; sourceNode?: Node; targetNode?: Node } => {
  let sourceId = initialSourceId;
  let targetId = initialTargetId;
  let sourceNode = nodes.find((node) => node.id === sourceId);
  let targetNode = nodes.find((node) => node.id === targetId);

  const sourceChildParent = rerouteChildPodConnection(sourceNode, nodes);
  if (sourceChildParent) {
    sourceId = sourceChildParent.id;
    sourceNode = sourceChildParent;
  }

  const targetChildParent = rerouteChildPodConnection(targetNode, nodes);
  if (targetChildParent) {
    targetId = targetChildParent.id;
    targetNode = targetChildParent;
  }

  return { sourceId, targetId, sourceNode, targetNode };
};

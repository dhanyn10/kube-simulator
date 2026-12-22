import type { Node } from '@xyflow/react';
import type { K8sNodeData } from '@/types';
import type { FlowState } from '@/store/types';
import { getNodeData, sortNodes, getAbsPos } from '@/features/canvas/helpers';
import { syncDeployment, syncContainerSize } from '@/store/nodeHelpers';
import {
  createNodeHandlers,
  ensureUniqueResourceName,
} from './nodeUtils';
import { formatPodName, sanitizeSlug } from '@/lib/utils';
import {
  buildAttachedResourceClearPatch,
  EMPTY_ATTACHED_RESOURCE_PATCH,
  hasAttachedResourceChange,
  pickAttachedResourceValues,
} from '@/features/workload/attachedResources';

export const WORKLOAD_CONTROLLERS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

// -- SPECIFIC NODE HANDLERS (To reduce complexity) --

/**
 * Transforms a standalone pod into a ReplicaSet controller group when scaling replicas > 1.
 *
 * @param nodeId Target pod node ID
 * @param updatedNode Updated pod node object
 * @param updatedData Updated node data payload
 * @param nodes Array of canvas nodes
 * @param get Store state getter
 * @returns Updated array of canvas nodes containing the new ReplicaSet group
 */
export const handleReplicaSetTransform = (nodeId: string, updatedNode: Node, updatedData: K8sNodeData, nodes: Node[], get: () => FlowState) => {
  const podPos = getAbsPos(nodeId, nodes);
  const groupId = `replicaset-${crypto.randomUUID().split('-')[0]}`;
  const newGroup: Node = {
    id: groupId, type: 'ReplicaSet', position: { x: podPos.x - 20, y: podPos.y - 40 },
    data: { ...updatedData, label: updatedData.label, restartPolicy: 'Always', ...createNodeHandlers(groupId, get) }
  };
  const tempPod = {
    ...updatedNode,
    parentId: groupId,
    position: { x: 20, y: 40 },
    data: {
      ...updatedNode.data,
        restartPolicy: 'Always',
      ...EMPTY_ATTACHED_RESOURCE_PATCH,
    }
  };
  const { updatedDeployment, laidOut } = syncDeployment(newGroup, [tempPod], 0, get, tempPod);
  return sortNodes([...nodes.filter(n => n.id !== nodeId), updatedDeployment, ...laidOut]);
};

/** Resolves the controller name behind a child pod label before renaming the parent. */
export const resolveCleanParentNameFromPod = (
  parentType: string,
  isStateful: boolean,
  updatedNode: Node,
  newData: Partial<K8sNodeData>
): string => {
  let rawName = newData.baseName || newData.label || '';
  if (isStateful) {
    rawName = rawName.replace(/-\d+$/, '');
  } else if (parentType === 'Deployment' || parentType === 'ReplicaSet') {
    const podData = updatedNode.data as K8sNodeData | undefined;
    const hash = podData?.podHash;
    const suf = podData?.replicaSuffix;
    if (hash && suf && rawName.endsWith(`-${hash}-${suf}`)) {
      rawName = rawName.slice(0, -(hash.length + suf.length + 2));
    } else if (hash && rawName.endsWith(`-${hash}`)) {
      rawName = rawName.slice(0, -(hash.length + 1));
    }
  }
  return sanitizeSlug(rawName);
};

export const handlePodParentSync = (_target: Node, updatedNode: Node, newData: Partial<K8sNodeData>, nodes: Node[], get: () => FlowState) => {
  const parent = nodes.find(n => n.id === updatedNode.parentId);
  if (!parent) return nodes;

  let updatedParent = parent;
  if (newData.label !== undefined || newData.baseName !== undefined) {
    const isStateful = parent.type === 'StatefulSet' || parent.data?.workloadType === 'StatefulSet';
    const cleanBase = resolveCleanParentNameFromPod(parent.type || '', isStateful, updatedNode, newData) || (parent.data as K8sNodeData)?.label || 'workload';
    const uniqueParentName = ensureUniqueResourceName(cleanBase, parent.type || 'StatefulSet', parent.parentId, nodes, parent.id);
    updatedParent = {
      ...parent,
      data: {
        ...parent.data,
        label: uniqueParentName,
        baseName: uniqueParentName,
      }
    };
  }

  const effectiveReplicas = newData.replicas ?? Number(updatedParent.data?.replicas || 0);

  if (updatedParent.type === 'ReplicaSet' && effectiveReplicas <= 1) {
    const groupPos = getAbsPos(updatedParent.id, nodes);
    const others = nodes.filter(n => n.id !== updatedParent.id && n.parentId !== updatedParent.id);
    const podData = updatedNode.data as K8sNodeData | undefined;
    const baseName = String(podData?.baseName || podData?.label || 'pod');
    const cleanBase = formatPodName(baseName, podData?.podHash, podData?.replicaSuffix, 1);
    const updatedPodWithCleanLabel = {
      ...updatedNode,
      parentId: undefined,
      position: groupPos,
      extent: undefined,
      data: {
        ...updatedNode.data,
        restartPolicy: 'Always',
        label: cleanBase,
        replicas: 1,
        parentReplicas: 1,
        ...pickAttachedResourceValues(updatedParent.data as K8sNodeData),
      }
    };
    return sortNodes([...others, updatedPodWithCleanLabel]);
  }

  const parentReplicas = Number(updatedParent.data?.replicas || 0);
  const isController = Boolean(WORKLOAD_CONTROLLERS.has(updatedParent.type));
  const replicasChange = (isController && newData.replicas !== undefined)
    ? (newData.replicas || 0) - parentReplicas : 0;

  const { updatedDeployment, laidOut } = syncDeployment(updatedParent, nodes, replicasChange, get, updatedNode);
  const others = nodes.filter(n => n.id !== parent.id && n.parentId !== parent.id);
  const resultNodes = sortNodes([...others, updatedDeployment, ...laidOut]);
  return syncContainerSize(parent.parentId, resultNodes);
};

/**
 * Synchronizes child pods and layout dimensions when updating a controller node.
 *
 * @param updatedNode Container node being updated
 * @param nodes Array of canvas nodes
 * @param get Store state getter
 * @returns Reconciled array of canvas nodes
 */
export const handleContainerSync = (updatedNode: Node, nodes: Node[], get: () => FlowState) => {
  const { updatedDeployment, laidOut } = syncDeployment(updatedNode, nodes, 0, get);
  const others = nodes.filter(n => n.id !== updatedNode.id && n.parentId !== updatedNode.id);
  const resultNodes = sortNodes([...others, updatedDeployment, ...laidOut]);
  return syncContainerSize(updatedNode.parentId, resultNodes);
};

/**
 * Synchronizes attached items (roles, configMaps, secrets, hpas, resourceLimits) across all matching Pod cards sharing the same group / parent deployment / baseName.
 *
 * @param updatedNode Target pod node being updated
 * @param updatedData Merged node data payload
 * @param newData Patch data containing changed fields
 * @param nodes Current array of canvas nodes
 * @returns Array of canvas nodes with synchronized attached items on sibling pods
 */
export const syncPodAttachedItemsGroup = (updatedNode: Node, updatedData: K8sNodeData, newData: Partial<K8sNodeData>, nodes: Node[]): Node[] => {
  if (!hasAttachedResourceChange(newData)) return nodes;

  const parentId = updatedNode.parentId;
  const parent = parentId ? nodes.find(n => n.id === parentId) : null;
  const isInsideController = Boolean(parent && WORKLOAD_CONTROLLERS.has(parent.type));

  if (updatedNode.type === 'Pod' && isInsideController) {
    return nodes.map((n) => {
      const nData = n.data as K8sNodeData;
      if (n.id === parentId) {
        return { ...n, data: { ...nData, ...pickAttachedResourceValues(newData) } };
      }
      if (n.parentId === parentId || n.id === updatedNode.id) {
        return { ...n, data: { ...nData, ...buildAttachedResourceClearPatch(newData) } };
      }
      return n;
    });
  }

  const targetBaseName = updatedData.baseName || updatedData.label;
  const targetPodHash = updatedData.podHash;

  return nodes.map((n) => {
    if (n.id === updatedNode.id) return n;
    const nData = n.data as K8sNodeData;
    const isSameParent = Boolean(updatedNode?.parentId && n.parentId === updatedNode.parentId);
    const isTargetParent = Boolean(updatedNode?.parentId && n.id === updatedNode.parentId);
    const isSameGroup = Boolean(targetPodHash && nData?.podHash === targetPodHash && (nData?.baseName || nData?.label) === targetBaseName);

    if ((n.type === 'Pod' && (isSameParent || isSameGroup)) || isTargetParent) {
      return { ...n, data: { ...nData, ...pickAttachedResourceValues(newData) } };
    }
    return n;
  });
};

/**
 * Dispatches node-specific synchronization logic after a node data update.
 *
 * @param nodeId Target node ID
 * @param updatedNode Updated node object
 * @param updatedData Merged updated node data payload
 * @param target Original node object before update
 * @param newData Updated fields patch
 * @param nodes Array of canvas nodes
 * @param get Store state getter
 * @returns Reconciled array of canvas nodes
 */
export const syncUpdatedNode = (nodeId: string, updatedNode: Node, updatedData: K8sNodeData, target: Node, newData: Partial<K8sNodeData>, nodes: Node[], get: () => FlowState) => {
  let nextNodes = nodes.map((n: Node) => n.id === nodeId ? updatedNode : n);
  if (updatedNode.type === 'Pod') {
    nextNodes = syncPodAttachedItemsGroup(updatedNode, updatedData, newData, nextNodes);
    const parent = nextNodes.find(n => n.id === updatedNode.parentId);
    const isStandaloneContext = !updatedNode.parentId || parent?.type === 'Namespace';

    if (isStandaloneContext && (updatedData.replicas || 0) > 1) {
      return handleReplicaSetTransform(nodeId, updatedNode, updatedData, nextNodes, get);
    }
    if (updatedNode.parentId) {
      const parent = nextNodes.find(n => n.id === updatedNode.parentId);
      if (parent && WORKLOAD_CONTROLLERS.has(parent.type)) {
        return handlePodParentSync(target, updatedNode, newData, nextNodes, get);
      }
    }
  }
  if (WORKLOAD_CONTROLLERS.has(updatedNode.type)) {
    nextNodes = syncPodAttachedItemsGroup(updatedNode, updatedData, newData, nextNodes);
    return handleContainerSync(updatedNode, nextNodes, get);
  }
  return nextNodes;
};

/**
 * Cleans up child pods and updates parent controller layouts during node deletion.
 *
 * @param node Node being deleted
 * @param currentNodes Array of canvas nodes
 * @param get Store state getter
 * @returns Reconciled array of canvas nodes
 */
export const processNodeDeletion = (node: Node, currentNodes: Node[], get: () => FlowState) => {
  let nextNodes = currentNodes;
  if (node.type === 'Deployment' || node.type === 'StatefulSet') nextNodes = nextNodes.filter(n => n.parentId !== node.id);
  if (node?.type === 'Pod' && node?.parentId) {
    const parent = nextNodes.find(n => n.id === node.parentId);
    if (parent && WORKLOAD_CONTROLLERS.has(parent.type)) {
      const nodeData = getNodeData(node);
      const { updatedDeployment, laidOut } = syncDeployment(parent, nextNodes, -(nodeData.replicas || 1), get);
      const others = nextNodes.filter(n => n.parentId !== parent.id || n.type !== 'Pod');
      nextNodes = [...others.map(n => n.id === parent.id ? updatedDeployment : n), ...laidOut];
    }
  }
  return nextNodes;
};

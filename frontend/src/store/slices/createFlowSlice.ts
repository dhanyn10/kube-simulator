import { StateCreator } from 'zustand';
import dagre from 'dagre';
import {
  Connection,
  Edge,
  Node,
  NodeChange,
  EdgeChange,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
} from '@xyflow/react';
import type { FlowState } from '@/store/types';
import type { K8sResourceLimitItem } from '@/types';
import { getConnectionError, checkPvcTemplateTopologyConflict } from '@/constants/connections';
import { resolveNodeNamespace } from '@/lib/namespaceUtils';
import { safeRandom } from '@/lib/utils';
import {
  buildLiveEdgeCreatedCommand,
  buildLiveEdgeDeletedCommand,
} from '@/lib/liveCommands';
import { runLiveCommand } from '@/store/handlers/liveCommandPort';
import { isNodeAccessForbidden } from '@/lib/rbacNodeHelpers';
import { hasUsableHpaResources } from '@/lib/resourceLimitHelpers';
import { evaluatePvcRealtimeStatus, syncPvcRealtimeState } from '@/lib/pvcAnalysis';
import { syncDeployment, syncContainerSize, isChildPodOf } from '@/store/nodeHelpers';
import {
  resolveEdgeHandlesByPosition,
  findBestCandidateInDirection,
  QuickConnectDirection,
} from '@/lib/quickConnectHelpers';
import {
  pruneConflictingServiceWorkloadEdges,
  resolveServiceWorkloadAttachment,
} from '@/lib/serviceSelectorResolver';

export type { QuickConnectDirection };
/** Layout directions supported by automatic graph layout. */
export type LayoutDirection = 'LR' | 'TB';

const NODE_TYPE_TO_RESOURCE: Record<string, string> = {
  Pod: 'pods',
  Service: 'services',
  PVC: 'persistentvolumeclaims',
  ConfigMap: 'configmaps',
  Secret: 'secrets',
  ReplicaSet: 'replicasets',
  StatefulSet: 'statefulsets',
};

const WORKLOAD_CONTROLLERS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const collectRemovedIngressServices = (
  ingressId: string,
  removedEdges: Edge[],
  allNodes: Node[]
): Set<string> => {
  const labels = new Set<string>();
  for (const edge of removedEdges) {
    if (edge.source !== ingressId) continue;
    const tNode = allNodes.find((n) => n.id === edge.target);
    if (tNode?.type === 'Service') {
      labels.add(String(tNode.data?.label || tNode.id));
    }
  }
  return labels;
};

const clearRemovedIngressServicesFromPaths = (
  rawPaths: any[] | undefined,
  removedLabels: Set<string>
): any[] | undefined => {
  if (!Array.isArray(rawPaths)) return rawPaths;
  return rawPaths.map((p) => (removedLabels.has(p?.serviceName) ? { ...p, serviceName: '' } : p));
};

const reconcileIngressOnRemovedEdges = (
  node: Node,
  removedEdges: Edge[],
  allNodes: Node[]
): Node => {
  if (removedEdges.length === 0) return node;

  const removedLabels = collectRemovedIngressServices(node.id, removedEdges, allNodes);
  if (removedLabels.size === 0) return node;

  const currentBackend = String(node.data?.backendServiceName || '');
  const rawPaths = node.data?.ingressPaths as any[] | undefined;
  const hasPathsMatch = Array.isArray(rawPaths) && rawPaths.some((p) => removedLabels.has(p?.serviceName));
  const hasBackendMatch = removedLabels.has(currentBackend);

  if (!hasBackendMatch && !hasPathsMatch) return node;

  const updatedPaths = clearRemovedIngressServicesFromPaths(rawPaths, removedLabels);
  const firstRemainingService = Array.isArray(updatedPaths) ? updatedPaths.find((p) => p?.serviceName)?.serviceName : '';

  return {
    ...node,
    data: {
      ...node.data,
      ...(hasBackendMatch ? { backendServiceName: String(firstRemainingService || '') } : {}),
      ...(hasPathsMatch ? { ingressPaths: updatedPaths } : {}),
    },
  };
};

const isServiceEdgeMatching = (
  edge: Edge,
  serviceNodeId: string,
  currentSelector: string,
  allNodes: Node[]
): boolean => {
  let targetId: string | undefined;
  if (edge.source === serviceNodeId) {
    targetId = edge.target;
  } else if (edge.target === serviceNodeId) {
    targetId = edge.source;
  } else {
    return false;
  }
  const target = allNodes.find((n) => n.id === targetId);
  if (!target) return false;
  const tLabel = (target.data?.label as string) || (target.data?.baseName as string) || target.id;
  return tLabel === currentSelector;
};

const reconcileServiceOnEdgeChange = (
  node: Node,
  nextEdges: Edge[],
  allNodes: Node[]
): Node => {
  const rawIngressTargets = node.data?.ingressTargets as string[] | undefined;
  if (Array.isArray(rawIngressTargets) && rawIngressTargets.length > 0) {
    const remainingTargets = rawIngressTargets.filter((lbl) =>
      nextEdges.some((e) => isServiceEdgeMatching(e, node.id, lbl, allNodes))
    );
    return {
      ...node,
      data: {
        ...node.data,
        selector: remainingTargets[0] || '',
        ingressTargets: remainingTargets.length > 0 ? remainingTargets : undefined,
      },
    };
  }

  if (node.data?.selector) {
    const currentSelector = String(node.data.selector);
    const hasMatch = nextEdges.some((e) => isServiceEdgeMatching(e, node.id, currentSelector, allNodes));
    if (!hasMatch) {
      return { ...node, data: { ...node.data, selector: '' } };
    }
  }
  return node;
};

const reconcileNodeOnEdgeChange = (
  node: Node,
  removedEdgeObjects: Edge[],
  nextEdges: Edge[],
  allNodes: Node[]
): Node => {
  if (node.type === 'Ingress') {
    return reconcileIngressOnRemovedEdges(node, removedEdgeObjects, allNodes);
  }
  if (node.type === 'Service') {
    return reconcileServiceOnEdgeChange(node, nextEdges, allNodes);
  }
  return node;
};

const emitRemovedEdgeCommands = (removeChanges: EdgeChange[], nodes: Node[], edges: Edge[]) => {
  for (const c of removeChanges) {
    if (!('id' in c)) continue;
    const removedEdge = edges.find((e) => e.id === c.id);
    if (!removedEdge) continue;
    const tNode = nodes.find((n) => n.id === removedEdge.target);
    const tLabel = (tNode?.data?.label as string) || removedEdge.target;
    runLiveCommand(buildLiveEdgeDeletedCommand(tLabel));
  }
};

const buildConnectedIngressData = (
  currentData: Record<string, any> | undefined,
  targetNodeInStore: Node | undefined,
  tgtId: string
): Record<string, any> => {
  const data = currentData || {};
  const targetLabel = (targetNodeInStore?.data?.label as string) || targetNodeInStore?.id || tgtId;
  const targetPort = Number(targetNodeInStore?.data?.port) || 80;
  const existingBackend = data.backendServiceName as string | undefined;
  const existingPaths = Array.isArray(data.ingressPaths) ? (data.ingressPaths as any[]) : [];

  if (existingPaths.length > 0) {
    const alreadyExists = existingPaths.some((p) => p?.serviceName === targetLabel);
    if (alreadyExists) {
      return {
        ...data,
        backendServiceName: existingBackend || targetLabel,
      };
    }
    return {
      ...data,
      backendServiceName: existingBackend || targetLabel,
      ingressPaths: [
        ...existingPaths,
        {
          id: safeRandom().toString(36).slice(2, 9),
          path: `/path-${existingPaths.length + 1}`,
          serviceName: targetLabel,
          servicePort: targetPort,
        },
      ],
    };
  }

  if (existingBackend && existingBackend !== targetLabel) {
    const primaryPath = (data.ingressPath as string) || '/';
    const primaryPort = Number(data.servicePort) || 80;
    return {
      ...data,
      ingressPaths: [
        {
          id: safeRandom().toString(36).slice(2, 9),
          path: primaryPath,
          serviceName: existingBackend,
          servicePort: primaryPort,
        },
        {
          id: safeRandom().toString(36).slice(2, 9),
          path: '/path-2',
          serviceName: targetLabel,
          servicePort: targetPort,
        },
      ],
    };
  }

  return {
    ...data,
    backendServiceName: targetLabel,
    servicePort: targetPort,
  };
};

const getDerivedResourcesForNode = (cn: Node, nodes: Node[], derivedResourcesSet: Set<string>) => {
  if (cn.type === 'Deployment' || cn.type === 'StatefulSet') {
    derivedResourcesSet.add(cn.type === 'StatefulSet' ? 'statefulsets' : 'deployments');
    const childPods = nodes.filter((p) => p.parentId === cn.id);
    if (childPods.length > 0 || ((cn.data?.replicas as number) || 0) > 0) {
      derivedResourcesSet.add('pods');
    }
    return;
  }
  const resourceName = cn.type ? NODE_TYPE_TO_RESOURCE[cn.type] : undefined;
  if (resourceName) {
    derivedResourcesSet.add(resourceName);
  }
};

const getConnectedNodesForRole = (roleNodeId: string, nodes: Node[], edges: Edge[]): Node[] => {
  const connectedNodeIds = new Set<string>();
  edges.forEach((e) => {
    if (e.source === roleNodeId) connectedNodeIds.add(e.target);
    else if (e.target === roleNodeId) connectedNodeIds.add(e.source);
  });
  return nodes.filter((n) => connectedNodeIds.has(n.id));
};

/**
 * Derives RBAC rules for Role nodes by inspecting the nodes connected to each Role
 * (via edges) and collecting derived resources with `getDerivedResourcesForNode`.
 * Returns a new nodes array when any rule changed; otherwise the input array.
 *
 * @param nodes - Current canvas nodes.
 * @param edges - Current canvas edges.
 * @returns Updated nodes array.
 */
export const syncRoleRulesFromConnections = (nodes: Node[], edges: Edge[]): Node[] => {
  const roleNodes = nodes.filter((n) => n.type === 'Role');
  if (roleNodes.length === 0) return nodes;

  let hasChanges = false;
  const updatedNodes = nodes.map((node) => {
    if (node.type !== 'Role') return node;

    const connectedNodes = getConnectedNodesForRole(node.id, nodes, edges);
    const derivedResourcesSet = new Set<string>();
    connectedNodes.forEach((cn) => getDerivedResourcesForNode(cn, nodes, derivedResourcesSet));

    const currentRules = (node.data.rules as any[]) || [{ apiGroups: [''], resources: [], verbs: ['get', 'list', 'watch'] }];
    const firstRule = currentRules[0] || { apiGroups: [''], resources: [], verbs: ['get', 'list', 'watch'] };
    const currentResources = (firstRule.resources as string[]) || [];

    const newResources = Array.from(derivedResourcesSet);
    const isSame = currentResources.length === newResources.length && newResources.every((r) => currentResources.includes(r));
    if (isSame) return node;

    hasChanges = true;
    const updatedRule = { ...firstRule, resources: newResources };
    return {
      ...node,
      data: {
        ...node.data,
        rules: [updatedRule, ...currentRules.slice(1)],
      },
    };
  });

  return hasChanges ? updatedNodes : nodes;
};

/** Core flow state and actions for nodes, edges, and selection. */
export interface FlowSlice {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  onReconnect: (oldEdge: Edge, newConnection: Connection) => void;
  validateEdge: (edge: Edge) => Edge;
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  onQuickConnect: (nodeId: string, direction: QuickConnectDirection) => void;
  autoLayout: (direction?: LayoutDirection) => void;
}

const computeAutoLayout = (nodes: Node[], edges: Edge[], direction: LayoutDirection): Node[] => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: direction, nodesep: 100, ranksep: 200 });

  const topLevelNodes = nodes.filter((n) => !n.parentId);

  topLevelNodes.forEach((node) => {
    const width = node.measured?.width || node.width || 150;
    const height = node.measured?.height || node.height || 100;
    dagreGraph.setNode(node.id, { width, height });
  });

  edges.forEach((edge) => {
    if (topLevelNodes.some((n) => n.id === edge.source) && topLevelNodes.some((n) => n.id === edge.target)) {
      dagreGraph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(dagreGraph);

  return nodes.map((node) => {
    if (node.parentId) return node;
    const nodeWithPosition = dagreGraph.node(node.id);
    const width = node.measured?.width || node.width || 150;
    const height = node.measured?.height || node.height || 100;

    return {
      ...node,
      position: {
        x: nodeWithPosition.x - width / 2,
        y: nodeWithPosition.y - height / 2,
      },
    };
  });
};

const collectGroupMemberMoves = (
  groupId: string,
  draggedNodeId: string,
  dx: number,
  dy: number,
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
          x: other.position.x + dx,
          y: other.position.y + dy,
        },
      });
    }
  }
  return moves;
};

const getGroupDragExtraChanges = (changes: NodeChange[], nodes: Node[]): NodeChange[] => {
  const extraChanges: NodeChange[] = [];
  const processedGroupIds = new Set<string>();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const changeIds = new Set(changes.filter((c) => c.type === 'position').map((c) => c.id));

  for (const change of changes) {
    if (change.type !== 'position' || !change.position) continue;
    const node = nodeMap.get(change.id);
    const groupId = node?.data?.groupId as string;
    if (!groupId || processedGroupIds.has(groupId)) continue;

    const dx = change.position.x - node.position.x;
    const dy = change.position.y - node.position.y;
    if (dx === 0 && dy === 0) continue;

    processedGroupIds.add(groupId);
    extraChanges.push(...collectGroupMemberMoves(groupId, node.id, dx, dy, nodes, changeIds));
  }
  return extraChanges;
};

const rerouteChildPodConnection = (
  podNode: Node | undefined,
  nodes: Node[]
): Node | undefined => {
  if (podNode?.type === 'Pod' && (podNode.parentId || podNode.data?.parentId)) {
    const parentId = String(podNode.parentId || podNode.data?.parentId);
    return nodes.find((n) => n.id === parentId && (n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet'));
  }
  return undefined;
};

const checkHpaPrerequisite = (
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

const filterAllowedNodeChanges = (
  changes: NodeChange[],
  nodes: Node[],
  activeIdentity: string,
  iamUsers: any[]
): NodeChange[] => {
  return changes.filter((change) => {
    if (change.type !== 'position' || !change.id) return true;
    const targetNode = nodes.find((n) => n.id === change.id);
    if (!targetNode) return true;
    return !isNodeAccessForbidden(activeIdentity, iamUsers, targetNode.type, targetNode.data, nodes);
  });
};

const syncNodeDimensionsOnChange = (allowedChanges: NodeChange[], nextNodes: Node[]): Node[] => {
  const dimensionChanges = allowedChanges.filter((c) => c.type === 'dimensions' && (c as any).dimensions);
  if (dimensionChanges.length === 0) return nextNodes;

  return nextNodes.map((n) => {
    const dimChange = dimensionChanges.find((c) => (c as any).id === n.id && (c as any).dimensions) as any;
    if (
      dimChange?.dimensions &&
      !n.data?.isManuallyResized &&
      !['Namespace', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(n.type || '')
    ) {
      const { width, height } = dimChange.dimensions;
      if (width > 0 && height > 0) {
        return {
          ...n,
          width,
          height,
          measured: { width, height },
        };
      }
    }
    return n;
  });
};

/**
 * NodeResizer reports its dragged dimensions through `onNodesChange`, which would
 * otherwise overwrite the authoritative workload card size chosen by the resize
 * handler (including an intentional snap-back). Re-apply the stored size instead.
 */
const applyWorkloadDimensionOverrides = (changes: NodeChange[], nodes: Node[]): NodeChange[] => {
  return changes.map((change) => {
    if (change.type !== 'dimensions' || !change.id || change.resizing === undefined) return change;
    const targetNode = nodes.find((n) => n.id === change.id);
    if (!targetNode?.type || !WORKLOAD_CONTROLLERS.has(targetNode.type)) return change;
    const width = targetNode.width ?? targetNode.measured?.width ?? change.dimensions?.width;
    const height = targetNode.height ?? targetNode.measured?.height ?? change.dimensions?.height;
    if (width === undefined || height === undefined) return change;
    return { ...change, dimensions: { width, height } };
  });
};

const syncParentContainersOnDimensionChange = (
  allowedChanges: NodeChange[],
  nextNodes: Node[],
  get: () => FlowState
): Node[] => {
  const hasDimensionChanges = allowedChanges.some((c) => c.type === 'dimensions');
  if (!hasDimensionChanges) return nextNodes;

  const parentIds = new Set<string>();
  for (const c of allowedChanges) {
    if (c.type === 'dimensions' && c.id) {
      const node = nextNodes.find((n) => n.id === c.id);
      if (node?.parentId) parentIds.add(node.parentId);
    }
  }
  if (parentIds.size === 0) return nextNodes;

  let containerSyncedNodes = nextNodes;
  for (const parentId of parentIds) {
    const parent = containerSyncedNodes.find((n) => n.id === parentId);
    const isController = Boolean(parent?.type && WORKLOAD_CONTROLLERS.has(parent.type));
    if (isController && parent) {
      const { updatedDeployment, laidOut } = syncDeployment(parent, containerSyncedNodes, 0, get);
      const others = containerSyncedNodes.filter((n) => n.id !== parent.id && !isChildPodOf(n, parent.id));
      containerSyncedNodes = [...others, updatedDeployment, ...laidOut];
    } else {
      containerSyncedNodes = syncContainerSize(parentId, containerSyncedNodes);
    }
  }
  return containerSyncedNodes;
};

const rerouteConnectionEndpoints = (
  initialSourceId: string,
  initialTargetId: string,
  nodes: Node[]
): { sourceId: string; targetId: string; sourceNode?: Node; targetNode?: Node } => {
  let sourceId = initialSourceId;
  let targetId = initialTargetId;
  let sourceNode = nodes.find((n) => n.id === sourceId);
  let targetNode = nodes.find((n) => n.id === targetId);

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

/** Context passed while synchronizing nodes connected to an edited node. */
export interface ConnectedNodeSyncContext {
  syncedNodesList: Node[];
  edgesList: Edge[];
  srcId: string;
  tgtId: string;
  srcNode?: Node;
  tgtNode?: Node;
}

const isValidServiceSelectorTarget = (
  serviceData: Record<string, any> | undefined,
  targetType: string
): boolean => {
  if (['deployment', 'statefulset', 'pod', 'replicaset'].includes(targetType)) {
    return true;
  }
  const serviceType = String(serviceData?.serviceType || 'ClusterIP');
  return targetType === 'ingress' && serviceType === 'LoadBalancer';
};

const buildConnectedServiceIngressData = (
  data: Record<string, any>,
  targetLabel: string,
  allNodes: Node[]
): Record<string, any> => {
  const existingList = Array.isArray(data.ingressTargets) ? (data.ingressTargets as string[]) : [];
  const currentSel = String(data.selector || '');
  const isCurrentSelIngress = Boolean(
    currentSel &&
    allNodes.some((item) => item.type === 'Ingress' && ((item.data?.label as string) || item.id) === currentSel)
  );
  const fallbackTargets = isCurrentSelIngress ? [currentSel] : [];
  const baseTargets = existingList.length > 0 ? existingList : fallbackTargets;
  const nextTargets = baseTargets.includes(targetLabel) ? baseTargets : [...baseTargets, targetLabel];
  return {
    ...data,
    selector: nextTargets[0] || targetLabel,
    ingressTargets: nextTargets,
  };
};

const buildConnectedServiceWorkloadData = (
  data: Record<string, any>,
  targetNodeInStore: Node | undefined,
  targetLabel: string,
  targetType: string
): Record<string, any> => {
  const workloadPort = Number(targetNodeInStore?.data?.port);
  const isStateful =
    targetType === 'statefulset' ||
    targetNodeInStore?.type === 'StatefulSet' ||
    targetNodeInStore?.data?.workloadType === 'StatefulSet';
  const shouldAutoHeadless = isStateful && (!data.serviceType || data.serviceType === 'ClusterIP');

  return {
    ...data,
    selector: targetLabel,
    ...(data.ingressTargets !== undefined ? { ingressTargets: undefined } : {}),
    ...(workloadPort ? { targetPort: workloadPort } : {}),
    ...(shouldAutoHeadless ? { serviceType: 'Headless' } : {}),
  };
};

const buildConnectedServiceData = (
  currentData: Record<string, any> | undefined,
  targetNodeInStore: Node | undefined,
  tgtId: string,
  targetType: string,
  allNodes: Node[]
): Record<string, any> => {
  const data = currentData || {};
  const targetLabel =
    (targetNodeInStore?.data?.label as string) ||
    (targetNodeInStore?.data?.baseName as string) ||
    targetNodeInStore?.id ||
    tgtId;

  if (targetType === 'ingress') {
    return buildConnectedServiceIngressData(data, targetLabel, allNodes);
  }
  return buildConnectedServiceWorkloadData(data, targetNodeInStore, targetLabel, targetType);
};

/**
 * Checks whether a Service node's current `selector` matches its source node label.
 * An empty selector is treated as "no selector configured" (returns true).
 *
 * @param serviceData - Data of the Service node.
 * @param sourceNode - The node connected to the Service.
 * @param srcId - Source node id fallback.
 * @returns True when the selector is unset or matches the source label.
 */
export const shouldApplyTargetServiceSelector = (
  serviceData: Record<string, any> | undefined,
  sourceNode?: Node,
  srcId?: string
): boolean => {
  const currentSelector = String(serviceData?.selector || '').trim();
  if (!currentSelector) return true;

  const sourceLabel = String(
    sourceNode?.data?.label ||
    sourceNode?.data?.baseName ||
    sourceNode?.id ||
    srcId ||
    ''
  ).trim();

  return currentSelector === sourceLabel;
};

const syncConnectedPvcNode = (
  node: Node,
  syncedNodesList: Node[],
  edgesList: Edge[]
): Node => {
  if (node.type !== 'PVC') return node;
  const realTimeStatus = evaluatePvcRealtimeStatus(node, syncedNodesList, edgesList);
  if (node.data?.pvcStatus === realTimeStatus) return node;
  return { ...node, data: { ...node.data, pvcStatus: realTimeStatus } };
};

/**
 * Syncs an updated source node in a connection pair: rebuilds Service data when the
 * source is an Ingress connected to a Service target (`buildConnectedIngressData`),
 * or when the source is a Service with a valid selector target.
 *
 * @param updated - The updated source node.
 * @param ctx - `ConnectedNodeSyncContext` with `syncedNodesList`, `srcId`, `srcNode`, `tgtId`, `tgtNode`.
 * @returns The (possibly updated) source node.
 */
export const syncConnectedSourceNode = (
  updated: Node,
  ctx: ConnectedNodeSyncContext
): Node => {
  const { syncedNodesList, tgtId, srcNode, tgtNode } = ctx;
  const sType = String(updated.type || updated.data?.type || srcNode?.type || '').toLowerCase();
  const targetNodeInStore = syncedNodesList.find((item) => item.id === tgtId);
  const tType = String(targetNodeInStore?.type || targetNodeInStore?.data?.type || tgtNode?.type || '').toLowerCase();

  if (sType === 'ingress' && tType === 'service') {
    return {
      ...updated,
      data: buildConnectedIngressData(updated.data, targetNodeInStore, tgtId),
    };
  }
  if (sType === 'service' && isValidServiceSelectorTarget(updated.data, tType)) {
    return {
      ...updated,
      data: buildConnectedServiceData(updated.data, targetNodeInStore, tgtId, tType, syncedNodesList),
    };
  }
  return updated;
};

/**
 * Syncs an updated target node in a connection pair: when the target is a Service
 * with a valid selector target and the source matches the selector, rebuilds Service data.
 *
 * @param updated - The updated target node.
 * @param ctx - `ConnectedNodeSyncContext` with `syncedNodesList`, `tgtId`, `srcId`, `srcNode`, `tgtNode`.
 * @returns The (possibly updated) target node.
 */
export const syncConnectedTargetNode = (
  updated: Node,
  ctx: ConnectedNodeSyncContext
): Node => {
  const { syncedNodesList, srcId, srcNode, tgtNode } = ctx;
  const tType = String(updated.type || updated.data?.type || tgtNode?.type || '').toLowerCase();
  const sourceNodeInStore = syncedNodesList.find((item) => item.id === srcId);
  const sType = String(sourceNodeInStore?.type || sourceNodeInStore?.data?.type || srcNode?.type || '').toLowerCase();

  if (tType === 'service' && isValidServiceSelectorTarget(updated.data, sType)) {
    if (shouldApplyTargetServiceSelector(updated.data, sourceNodeInStore, srcId)) {
      return {
        ...updated,
        data: buildConnectedServiceData(updated.data, sourceNodeInStore, srcId, sType, syncedNodesList),
      };
    }
  }
  return updated;
};

const updateConnectedNodeState = (
  n: Node,
  ctx: ConnectedNodeSyncContext
): Node => {
  const updated = syncConnectedPvcNode(n, ctx.syncedNodesList, ctx.edgesList);
  if (updated.id === ctx.srcId) {
    return syncConnectedSourceNode(updated, ctx);
  }
  if (updated.id === ctx.tgtId) {
    return syncConnectedTargetNode(updated, ctx);
  }
  return updated;
};

const getConnectedPvcEndpoint = (
  edge: Edge,
  pvcId: string,
  workloadId: string
): string | null => {
  if (edge.source === pvcId && edge.target !== workloadId) {
    return edge.target;
  }
  if (edge.target === pvcId && edge.source !== workloadId) {
    return edge.source;
  }
  return null;
};

const collectExistingPvcWorkloads = (
  currentEdgeId: string | undefined,
  pvcId: string,
  workloadId: string,
  nodes: Node[],
  edges: Edge[]
): Node[] => {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const workloads: Node[] = [];

  for (const e of edges) {
    if (e.id === currentEdgeId) continue;
    const otherId = getConnectedPvcEndpoint(e, pvcId, workloadId);
    if (!otherId) continue;
    const node = nodeMap.get(otherId);
    if (node) {
      workloads.push(node);
    }
  }

  return workloads;
};

/**
 * Validates the PVC topology for a new edge connection: when neither endpoint is a PVC,
 * returns null. Otherwise derives the PVC/workload pair and returns an error string when
 * the pair is invalid (e.g. Multi-Attach / Cross-Namespace Binding / Volume Claim Template
 * conflicts), or null when topology is valid.
 *
 * @param edge - The new edge being connected.
 * @param sourceNode - Source node of the edge.
 * @param targetNode - Target node of the edge.
 * @param nodes - All canvas nodes.
 * @param edges - All canvas edges.
 * @returns Error message string or null when no topology error.
 */
export const checkPvcTopologyError = (
  edge: Edge,
  sourceNode: Node,
  targetNode: Node,
  nodes: Node[],
  edges: Edge[]
): string | null => {
  if (sourceNode.type !== 'PVC' && targetNode.type !== 'PVC') {
    return null;
  }

  const isSourcePvc = sourceNode.type === 'PVC';
  const pvcNode = isSourcePvc ? sourceNode : targetNode;
  const workloadNode = isSourcePvc ? targetNode : sourceNode;

  const existingWorkloads = collectExistingPvcWorkloads(
    edge.id,
    pvcNode.id,
    workloadNode.id,
    nodes,
    edges
  );

  return checkPvcTemplateTopologyConflict(pvcNode, workloadNode, existingWorkloads);
};

const resolveConnectionHandles = (
  connection: Connection,
  sourceNode?: Node,
  targetNode?: Node,
  nodes: Node[] = []
): { sourceHandle?: string | null; targetHandle?: string | null } => {
  if (connection.sourceHandle && connection.targetHandle) {
    return { sourceHandle: connection.sourceHandle, targetHandle: connection.targetHandle };
  }
  const defaultHandles = resolveEdgeHandlesByPosition(sourceNode, targetNode, nodes);
  return {
    sourceHandle: connection.sourceHandle || defaultHandles.sourceHandle,
    targetHandle: connection.targetHandle || defaultHandles.targetHandle,
  };
};

const applyConnectedNodesSync = (
  state: FlowState,
  newEdge: Edge,
  sourceId: string,
  targetId: string,
  sourceNode?: Node,
  targetNode?: Node
): { nextEdges: Edge[]; nextNodes: Node[] } => {
  let nextEdges = addEdge(newEdge, state.edges);
  let nextNodes = syncRoleRulesFromConnections(state.nodes, nextEdges);
  const nodeMap = new Map(nextNodes.map((n) => [String(n.id), n]));
  const attachment = resolveServiceWorkloadAttachment(newEdge, nodeMap);

  // A Service can only select a single app label. When a workload is attached,
  // rewire the canvas to that label so no drawn edge contradicts the YAML.
  if (attachment) {
    nextEdges = pruneConflictingServiceWorkloadEdges(
      attachment.serviceId,
      attachment.label,
      nodeMap,
      nextEdges
    );
  }

  nextNodes = nextNodes.map((n) =>
    updateConnectedNodeState(n, {
      syncedNodesList: nextNodes,
      edgesList: nextEdges,
      srcId: sourceId,
      tgtId: targetId,
      srcNode: sourceNode,
      tgtNode: targetNode,
    })
  );

  if (attachment) {
    nextNodes = nextNodes.map((n) =>
      String(n.id) === attachment.serviceId
        ? { ...n, data: { ...n.data, selector: attachment.label } }
        : n
    );
  }

  const hasPvc = sourceNode?.type === 'PVC' || targetNode?.type === 'PVC' || nextNodes.some((n) => n.type === 'PVC');
  if (hasPvc) {
    const pvcSynced = syncPvcRealtimeState(nextNodes, nextEdges);
    nextNodes = pvcSynced.nodes;
    nextEdges = pvcSynced.edges;
  }

  return { nextEdges, nextNodes };
};

/**
 * Creates the flow slice of the flow store: nodes, edges, and their actions
 * (add/update/delete/cut/copy/paste nodes & edges, layout, connection sync,
 * autoLayout, etc.).
 *
 * @param set - Zustand setter.
 * @param get - Zustand getter.
 * @returns The FlowSlice object (state + actions).
 */
export const createFlowSlice: StateCreator<FlowState, [], [], FlowSlice> = (set, get) => ({
  nodes: [],
  edges: [],
  autoLayout: (direction = 'LR') => {
    const nextNodes = computeAutoLayout(get().nodes, get().edges, direction);
    set({
      nodes: nextNodes,
      lastActionId: `layout-${Date.now()}`,
      lastActionName: 'Auto Layout',
    });
  },
  onNodesChange: (changes: NodeChange[]) => {
    const { nodes, activeIdentity, iamUsers } = get();
    const allowedChanges = filterAllowedNodeChanges(changes, nodes, activeIdentity, iamUsers || []);
    const extraChanges = getGroupDragExtraChanges(allowedChanges, nodes);

    const appliedChanges = applyWorkloadDimensionOverrides(allowedChanges, nodes);

    set((state) => {
      const nextNodes = applyNodeChanges([...appliedChanges, ...extraChanges], state.nodes);
      const dimensionSyncedNodes = syncNodeDimensionsOnChange(allowedChanges, nextNodes);
      const containerSyncedNodes = syncParentContainersOnDimensionChange(allowedChanges, dimensionSyncedNodes, get);
      const syncedNodes = syncRoleRulesFromConnections(containerSyncedNodes, state.edges);
      return { nodes: syncedNodes };
    });
  },
  onEdgesChange: (changes: EdgeChange[]) => {
    const { nodes, edges } = get();
    const removeChanges = changes.filter((c) => c.type === 'remove');
    emitRemovedEdgeCommands(removeChanges, nodes, edges);

    set((state) => {
      let nextEdges = applyEdgeChanges(changes, state.edges);
      let syncedNodes = syncRoleRulesFromConnections(state.nodes, nextEdges);

      const removedEdgeObjects = removeChanges
        .map((c) => ('id' in c ? state.edges.find((e) => e.id === c.id) : undefined))
        .filter((e): e is Edge => Boolean(e));

      syncedNodes = syncedNodes.map((node) =>
        reconcileNodeOnEdgeChange(node, removedEdgeObjects, nextEdges, state.nodes)
      );

      if (syncedNodes.some((n) => n.type === 'PVC')) {
        const pvcSynced = syncPvcRealtimeState(syncedNodes, nextEdges);
        syncedNodes = pvcSynced.nodes;
        nextEdges = pvcSynced.edges;
      }

      const isRemoval = removeChanges.length > 0;
      return {
        edges: nextEdges,
        nodes: syncedNodes,
        ...(isRemoval ? {
          lastActionId: `edge-remove-${Date.now()}`,
          lastActionName: 'Delete Edge',
        } : {}),
      };
    });
  },
  validateEdge: (edge: Edge) => {
    const { nodes, edges } = get();
    const sourceNode = nodes.find((n) => n.id === edge.source);
    const targetNode = nodes.find((n) => n.id === edge.target);
    if (!sourceNode || !targetNode) return edge;

    const sourceNamespace = resolveNodeNamespace(sourceNode, nodes);
    const targetNamespace = resolveNodeNamespace(targetNode, nodes);
    let error = getConnectionError(
      sourceNode.type || '',
      targetNode.type || '',
      sourceNode.data,
      targetNode.data,
      sourceNamespace,
      targetNamespace
    );
    if (!error) {
      error = checkPvcTopologyError(edge, sourceNode, targetNode, nodes, edges);
    }
    return {
      ...edge,
      data: { ...edge.data, validationError: error },
    };
  },
  onConnect: (connection: Connection) => {
    const { nodes, validateEdge, activeIdentity, iamUsers, addLog } = get();
    const initialSourceNode = nodes.find((n) => n.id === connection.source);
    const initialTargetNode = nodes.find((n) => n.id === connection.target);

    if (
      isNodeAccessForbidden(activeIdentity, iamUsers || [], initialSourceNode?.type, initialSourceNode?.data, nodes) ||
      isNodeAccessForbidden(activeIdentity, iamUsers || [], initialTargetNode?.type, initialTargetNode?.data, nodes)
    ) {
      addLog('warn', `[API Server Auth] Connection rejected: User "${activeIdentity}" cannot connect forbidden card(s).`, 'UI');
      return;
    }

    const { sourceId, targetId, sourceNode, targetNode } = rerouteConnectionEndpoints(
      connection.source!,
      connection.target!,
      nodes
    );

    const { sourceHandle, targetHandle } = resolveConnectionHandles(connection, sourceNode, targetNode, nodes);

    if (!checkHpaPrerequisite(sourceNode, targetNode, addLog, get().savedResourceLimits)) {
      return;
    }

    const newEdge = validateEdge({
      ...connection,
      id: `e${sourceId}-${targetId}-${Date.now()}`,
      type: 'custom',
      source: sourceId,
      target: targetId,
      sourceHandle,
      targetHandle,
    } as Edge);

    if (newEdge.data?.validationError) {
      addLog('warn', `[Connection Alert] ${newEdge.data.validationError}`, 'UI');
    }

    let isAdded = false;
    set((state) => {
      if (state.edges.some((e) => e.source === sourceId && e.target === targetId)) return state;

      isAdded = true;
      const { nextEdges, nextNodes } = applyConnectedNodesSync(
        state,
        newEdge,
        sourceId,
        targetId,
        sourceNode,
        targetNode
      );

      return {
        edges: nextEdges,
        nodes: nextNodes,
        lastActionId: `connect-${Date.now()}`,
        lastActionName: 'Connect Nodes',
      };
    });

    if (isAdded) {
      const sLabel = (sourceNode?.data?.label as string) || sourceId;
      const tLabel = (targetNode?.data?.label as string) || targetId;
      runLiveCommand(buildLiveEdgeCreatedCommand(sLabel, tLabel));
    }
  },
  onReconnect: (oldEdge: Edge, newConnection: Connection) => {
    const { validateEdge, nodes } = get();
    const nodeMap = new Map(nodes.map((n) => [String(n.id), n]));

    set((state) => {
      let nextEdges = state.edges.map((e) =>
        e.id === oldEdge.id ? validateEdge({ ...e, ...newConnection }) : e
      );
      let nextNodes = state.nodes;
      const merged = nextEdges.find((e) => e.id === oldEdge.id);

      if (merged) {
        const attachment = resolveServiceWorkloadAttachment(merged, nodeMap);
        if (attachment) {
          nextEdges = pruneConflictingServiceWorkloadEdges(
            attachment.serviceId,
            attachment.label,
            nodeMap,
            nextEdges
          );
          nextNodes = nextNodes.map((n) =>
            String(n.id) === attachment.serviceId
              ? { ...n, data: { ...n.data, selector: attachment.label } }
              : n
          );
        }
      }

      return { edges: nextEdges, nodes: nextNodes };
    });
  },
  setNodes: (nodes: Node[]) => set({ nodes }),
  setEdges: (edges: Edge[]) => {
    set((state) => {
      const syncedNodes = syncRoleRulesFromConnections(state.nodes, edges);
      return { edges, nodes: syncedNodes };
    });
  },
  onQuickConnect: (nodeId: string, direction: QuickConnectDirection) => {
    const { nodes, edges, onConnect } = get();
    const sourceNode = nodes.find((n) => n.id === nodeId);
    if (!sourceNode) return;

    const candidateResult = findBestCandidateInDirection(sourceNode, direction, nodes, edges);
    if (!candidateResult) return;

    const { edgeSource, edgeTarget } = candidateResult;
    const handles = resolveEdgeHandlesByPosition(edgeSource, edgeTarget, nodes);

    if (
      edgeSource.type === 'Internet' &&
      edgeTarget.type === 'Service' &&
      (!edgeTarget.data?.serviceType || edgeTarget.data.serviceType === 'ClusterIP')
    ) {
      set((state) => ({
        nodes: state.nodes.map((n) =>
          n.id === edgeTarget.id
            ? { ...n, data: { ...n.data, serviceType: 'LoadBalancer' } }
            : n
        ),
      }));
    }

    onConnect({
      source: edgeSource.id,
      target: edgeTarget.id,
      sourceHandle: handles.sourceHandle,
      targetHandle: handles.targetHandle,
    });
    set({
      lastActionId: `connect-${Date.now()}`,
      lastActionName: 'Connect Nodes',
    });
  },
});

import type { Edge, Node } from '@xyflow/react';
import { evaluatePvcRealtimeStatus } from '@/features/simulation/pvcAnalysis';
import { buildConnectedIngressData } from './flowEdgeHelpers';

/** Context passed while synchronizing nodes connected to an edited node. */
export interface ConnectedNodeSyncContext {
  syncedNodesList: Node[];
  edgesList: Edge[];
  srcId: string;
  tgtId: string;
  srcNode?: Node;
  tgtNode?: Node;
}

export const isValidServiceSelectorTarget = (
  serviceData: Record<string, any> | undefined,
  targetType: string
): boolean => {
  if (['deployment', 'statefulset', 'pod', 'replicaset'].includes(targetType)) {
    return true;
  }
  const serviceType = String(serviceData?.serviceType || 'ClusterIP');
  return targetType === 'ingress' && serviceType === 'LoadBalancer';
};

export const buildConnectedServiceIngressData = (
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

export const buildConnectedServiceWorkloadData = (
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

export const buildConnectedServiceData = (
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

export const syncConnectedPvcNode = (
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

export const updateConnectedNodeState = (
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

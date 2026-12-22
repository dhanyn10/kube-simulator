import type { Edge, Node } from '@xyflow/react';
import type { K8sNodeData } from '@/types';
import { ensureUniqueResourceName } from './nodeUtils';
import { WORKLOAD_CONTROLLERS } from './nodeUpdateSyncHelpers';
import {
  buildLiveScaleCommand,
  buildLiveSetImageCommand,
  buildLiveSetResourcesCommand,
} from '@/features/terminal/liveCommands';
import { runLiveCommand } from '@/features/terminal/liveCommandPort';

export const sanitizeAndUpdateServiceSelector = (
  target: Node,
  newData: Partial<K8sNodeData>,
  updatedData: K8sNodeData,
  nodes: Node[]
): K8sNodeData => {
  if (target?.type === 'Service' && newData?.serviceType && newData?.serviceType !== 'LoadBalancer') {
    const hasIngressTargets = Array.isArray(updatedData.ingressTargets) && updatedData.ingressTargets.length > 0;
    const currentSelector = updatedData.selector;
    const isIngressTarget = Boolean(
      currentSelector &&
      nodes.some((n) => n?.type === 'Ingress' && (n?.data?.label === currentSelector || n?.id === currentSelector))
    );
    if (hasIngressTargets || isIngressTarget) {
      return {
        ...updatedData,
        selector: '',
        ...(hasIngressTargets ? { ingressTargets: undefined } : {}),
      };
    }
  }
  return updatedData;
};

export const collectWorkloadPortSyncTargets = (
  target: Node,
  updatedData: K8sNodeData,
  nodes: Node[]
): { targetLabels: Set<string>; targetIds: Set<string> } => {
  const targetLabels = new Set<string>([String(updatedData.label || updatedData.baseName || target.id)]);
  const targetIds = new Set<string>([target.id]);

  if (target.parentId) {
    const parentNode = nodes.find((n) => n.id === target.parentId);
    if (parentNode && WORKLOAD_CONTROLLERS.has(parentNode.type)) {
      targetLabels.add(String(parentNode.data?.label || parentNode.data?.baseName || parentNode.id));
      targetIds.add(parentNode.id);
    }
  }
  return { targetLabels, targetIds };
};

export const propagateWorkloadPortToServices = (
  target: Node,
  newData: Partial<K8sNodeData>,
  updatedData: K8sNodeData,
  nodes: Node[],
  edges: Edge[]
): Node[] => {
  if (newData.port === undefined || !['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet'].includes(target.type || '')) {
    return nodes;
  }

  const nextPort = Number(newData.port) || 80;
  const { targetLabels, targetIds } = collectWorkloadPortSyncTargets(target, updatedData, nodes);

  return nodes.map((n) => {
    if (n.type !== 'Service') return n;
    const selectorMatches = targetLabels.has(String(n.data?.selector || ''));
    const edgeMatches = edges.some((e) => e.source === n.id && targetIds.has(e.target));
    if (!selectorMatches && !edgeMatches) return n;
    return {
      ...n,
      data: {
        ...n.data,
        targetPort: nextPort,
      },
    };
  });
};

export const applyUniqueLabelSanitization = (
  target: Node,
  targetData: K8sNodeData,
  newData: Partial<K8sNodeData>,
  sanitizedData: Partial<K8sNodeData>,
  nodes: Node[]
): Partial<K8sNodeData> => {
  if (newData.label === undefined && newData.baseName === undefined) {
    return sanitizedData;
  }
  const rawNewName = newData.label || newData.baseName || targetData.label || targetData.baseName;
  const uniqueName = ensureUniqueResourceName(
    rawNewName,
    target.type || '',
    target.parentId,
    nodes,
    target.id
  );
  const next: Partial<K8sNodeData> = { ...sanitizedData, label: uniqueName };
  if (target.type === 'Pod' || target.type === 'Deployment' || target.type === 'StatefulSet' || target.type === 'ReplicaSet') {
    next.baseName = uniqueName;
  }
  return next;
};

export const emitLiveUpdateLogs = (
  target: Node,
  targetData: K8sNodeData,
  newData: Partial<K8sNodeData>,
  prevReplicas: any,
  prevImage: any
) => {
  const nodeLabel = (targetData.label as string) || target.id;
  const nodeType = target.type || 'Deployment';

  if (newData.replicas !== undefined && newData.replicas !== prevReplicas) {
    runLiveCommand(buildLiveScaleCommand(nodeLabel, nodeType, newData.replicas, prevReplicas));
  }
  if (newData.image !== undefined && newData.image !== prevImage) {
    runLiveCommand(buildLiveSetImageCommand(nodeLabel, nodeType, newData.image, prevImage));
  }
  if (
    (newData.cpuLimit !== undefined && newData.cpuLimit !== targetData.cpuLimit) ||
    (newData.memoryLimit !== undefined && newData.memoryLimit !== targetData.memoryLimit)
  ) {
    runLiveCommand(buildLiveSetResourcesCommand(
      nodeLabel,
      nodeType,
      newData.cpuLimit ?? targetData.cpuLimit,
      newData.memoryLimit ?? targetData.memoryLimit
    ));
  }
};

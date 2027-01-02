import type { Edge, Node } from '@xyflow/react';
import type { K8sNodeData } from '@/types';
import { sanitizeSlug } from '@/lib/utils';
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

const collectWorkloadPortSyncTargets = (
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

const matchesServiceReference = (
  value: unknown,
  serviceId: string,
  serviceLabels: readonly string[]
): boolean => {
  if (typeof value !== 'string' || !value.trim()) return false;
  const candidate = value.trim();
  if (candidate === serviceId || serviceLabels.includes(candidate)) return true;
  const candidateSlug = sanitizeSlug(candidate);
  return serviceLabels.some((label) => sanitizeSlug(label) === candidateSlug);
};

/** Keeps Ingress backend/path ports in sync when a Service node's port changes. */
export const propagateServicePortToIngresses = (
  target: Node,
  targetData: K8sNodeData,
  newData: Partial<K8sNodeData>,
  updatedData: K8sNodeData,
  nodes: Node[],
  edges: Edge[]
): Node[] => {
  if (target.type !== 'Service' || newData.port === undefined) return nodes;

  const nextPort = Number(newData.port) || 80;
  const serviceId = String(target.id);
  const serviceLabels = [
    targetData.label,
    targetData.baseName,
    updatedData.label,
    updatedData.baseName,
  ]
    .filter((label): label is string => typeof label === 'string' && label.length > 0);

  return nodes.map((node) => {
    if (node.type !== 'Ingress' || !node.data) return node;
    const data = node.data as Record<string, any>;
    const paths = Array.isArray(data.ingressPaths) ? data.ingressPaths : undefined;
    let pathsChanged = false;
    const nextPaths = paths?.map((rule: any) => {
      if (!matchesServiceReference(rule?.serviceName, serviceId, serviceLabels)) return rule;
      if (Number(rule.servicePort) === nextPort) return rule;
      pathsChanged = true;
      return { ...rule, servicePort: nextPort };
    });

    const connectedViaEdge = edges.some(
      (edge) =>
        (edge.source === node.id && edge.target === serviceId) ||
        (edge.source === serviceId && edge.target === node.id)
    );
    const backendMatches =
      matchesServiceReference(data.backendServiceName, serviceId, serviceLabels) ||
      (!data.backendServiceName && connectedViaEdge);
    const firstPathMatches =
      Boolean(paths?.[0]) && matchesServiceReference(paths?.[0]?.serviceName, serviceId, serviceLabels);
    const updateTopLevelPort =
      (backendMatches || firstPathMatches) && Number(data.servicePort) !== nextPort;

    if (!pathsChanged && !updateTopLevelPort) return node;

    const nextData: Record<string, any> = { ...data };
    if (pathsChanged) nextData.ingressPaths = nextPaths;
    if (updateTopLevelPort) nextData.servicePort = nextPort;
    return { ...node, data: nextData as K8sNodeData };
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

import type { Edge, Node } from '@xyflow/react';
import type { K8sNodeData } from '@/types';

export const getIngressTargetServices = (
  targetNode: Node,
  newData: Partial<K8sNodeData>
): Set<string> => {
  const effectivePaths = newData.ingressPaths ?? (targetNode.data?.ingressPaths as any[] | undefined);
  if (Array.isArray(effectivePaths) && effectivePaths.length > 1) {
    const names = effectivePaths
      .map((p) => String(p?.serviceName || '').trim())
      .filter(Boolean);
    return new Set(names);
  }
  const effectiveBackend = newData.backendServiceName ?? (targetNode.data?.backendServiceName as string | undefined);
  return effectiveBackend ? new Set([effectiveBackend]) : new Set();
};

export const syncIngressEdgesFromFormSelection = (
  targetNode: Node,
  newData: Partial<K8sNodeData>,
  nodes: Node[],
  edges: Edge[]
): Edge[] => {
  const targetServices = getIngressTargetServices(targetNode, newData);

  let nextEdges = edges.filter((e) => {
    if (e.source !== targetNode.id) return true;
    const target = nodes.find((n) => n.id === e.target);
    if (!target || target?.type !== 'Service') return true;
    const svcLabel = (target.data?.label as string) || target.id;
    return targetServices.has(svcLabel);
  });

  if (targetServices.size > 0) {
    const matchingServices = nodes.filter(
      (n) => n?.type === 'Service' && targetServices.has((n.data?.label as string) || n.id)
    );

    matchingServices.forEach((s) => {
      const edgeExists = nextEdges.some((e) => e.source === targetNode.id && e.target === s.id);
      if (!edgeExists) {
        nextEdges.push({
          id: `e-${targetNode.id}-${s.id}-${Date.now()}`,
          source: targetNode.id,
          target: s.id,
          type: 'custom',
          sourceHandle: 'right-s',
          targetHandle: 'left-t',
        });
      }
    });
  }

  return nextEdges;
};

export const getServiceTargetLabels = (
  targetNode: Node,
  newData: Partial<K8sNodeData>,
  effectiveServiceType: string
): Set<string> => {
  const effectiveIngressTargets =
    newData.ingressTargets ?? (targetNode.data?.ingressTargets as string[] | undefined);

  if (effectiveServiceType === 'LoadBalancer' && Array.isArray(effectiveIngressTargets) && effectiveIngressTargets.length > 0) {
    return new Set(effectiveIngressTargets.map((item) => String(item).trim()).filter(Boolean));
  }

  const effectiveSelector = newData.selector ?? targetNode.data?.selector;
  return effectiveSelector ? new Set([String(effectiveSelector)]) : new Set();
};

export const syncServiceEdgesFromFormSelection = (
  targetNode: Node,
  newData: Partial<K8sNodeData>,
  nodes: Node[],
  edges: Edge[]
): Edge[] => {
  const effectiveServiceType = String(newData.serviceType ?? targetNode.data?.serviceType ?? 'ClusterIP');
  const desiredTargets = getServiceTargetLabels(targetNode, newData, effectiveServiceType);

  const nextEdges = edges.filter((e) => {
    const isOutgoing = e.source === targetNode.id;
    const isIncoming = e.target === targetNode.id;
    if (!isOutgoing && !isIncoming) return true;

    const otherId = isOutgoing ? e.target : e.source;
    const target = nodes.find((n) => n.id === otherId);
    if (!target) return true;

    const workloadTypes = ['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet'];
    if (isOutgoing) {
      if (![...workloadTypes, 'Ingress'].includes(target.type || '')) return true;
      if (target.type === 'Ingress' && effectiveServiceType !== 'LoadBalancer') return false;
    } else if (!workloadTypes.includes(target.type || '')) {
      // Incoming traffic sources (Ingress, Internet) are not selector targets.
      return true;
    }

    if (desiredTargets.size === 0) return false;
    const tLabel = (target.data?.label as string) || (target.data?.baseName as string) || target.id;
    return desiredTargets.has(tLabel);
  });

  if (desiredTargets.size > 0) {
    const matchingTargets = nodes.filter((n) => {
      if (n?.type === 'Ingress' && effectiveServiceType !== 'LoadBalancer') return false;
      if (!['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet', 'Ingress'].includes(n?.type || '')) return false;
      if (n?.type === 'Pod' && (n?.parentId || n?.data?.parentId)) return false;
      const tLabel = (n.data?.label as string) || (n.data?.baseName as string) || n.id;
      return desiredTargets.has(tLabel);
    });

    matchingTargets.forEach((w) => {
      const edgeExists = nextEdges.some((e) => e.source === targetNode.id && e.target === w.id);
      if (!edgeExists) {
        nextEdges.push({
          id: `e-${targetNode.id}-${w.id}-${Date.now()}`,
          source: targetNode.id,
          target: w.id,
          type: 'custom',
          sourceHandle: 'right-s',
          targetHandle: 'left-t',
        });
      }
    });
  }

  return nextEdges;
};

/**
 * Synchronizes visual canvas edges when a target resource is selected in node Form Settings.
 *
 * @param targetNode Node being updated
 * @param newData Changed properties patch
 * @param nodes Current canvas nodes
 * @param edges Current canvas edges
 * @returns Updated array of canvas edges
 */
export const syncEdgesFromFormSelection = (
  targetNode: Node,
  newData: Partial<K8sNodeData>,
  nodes: Node[],
  edges: Edge[]
): Edge[] => {
  let nextEdges = [...edges];

  // Service form selector update
  if (targetNode.type === 'Service') {
    nextEdges = syncServiceEdgesFromFormSelection(targetNode, newData, nodes, nextEdges);
  }

  // Ingress form backendServiceName or ingressPaths update
  if (
    targetNode?.type === 'Ingress' &&
    (newData?.backendServiceName !== undefined || newData?.ingressPaths !== undefined)
  ) {
    nextEdges = syncIngressEdgesFromFormSelection(targetNode, newData, nodes, nextEdges);
  }

  return nextEdges;
};

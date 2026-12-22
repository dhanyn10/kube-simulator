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

export const invalidateIngressReference = (n: Node, oldLabel: string): Node => {
  const matchesBackend = n.data?.backendServiceName === oldLabel;
  const rawPaths = n.data?.ingressPaths as any[] | undefined;
  const matchesPaths = Array.isArray(rawPaths) && rawPaths.some((p) => p?.serviceName === oldLabel);

  if (!matchesBackend && !matchesPaths) return n;

  const updatedPaths = Array.isArray(rawPaths)
    ? rawPaths.map((p) => (p?.serviceName === oldLabel ? { ...p, serviceName: '' } : p))
    : rawPaths;

  return {
    ...n,
    data: {
      ...n.data,
      ...(matchesBackend ? { backendServiceName: '' } : {}),
      ...(matchesPaths ? { ingressPaths: updatedPaths } : {}),
    },
  };
};

export const invalidateServiceReference = (n: Node, oldLabel: string): Node => {
  const rawIngressTargets = n.data?.ingressTargets as string[] | undefined;
  const hasIngressMatch = Array.isArray(rawIngressTargets) && rawIngressTargets.includes(oldLabel);
  const hasSelectorMatch = n.data?.selector === oldLabel;

  if (!hasIngressMatch && !hasSelectorMatch) return n;

  const remainingIngressTargets = Array.isArray(rawIngressTargets)
    ? rawIngressTargets.filter((item) => item !== oldLabel)
    : undefined;

  const nextTargets = remainingIngressTargets && remainingIngressTargets.length > 0
    ? remainingIngressTargets
    : undefined;

  const nextSelector = nextTargets ? nextTargets[0] : '';

  return {
    ...n,
    data: {
      ...n.data,
      selector: nextSelector,
      ...(hasIngressMatch ? { ingressTargets: nextTargets } : {}),
    },
  };
};

/**
 * Invalidates Service selectors and Ingress backend service references pointing to a deleted or renamed resource label.
 *
 * @param oldLabel Deleted or previous resource label
 * @param nodes Array of canvas nodes
 * @returns Reconciled array of canvas nodes with invalidated references
 */
export const invalidateTargetReferences = (oldLabel: string | undefined, nodes: Node[]): Node[] => {
  if (!oldLabel) return nodes;

  return nodes.map((n) => {
    if (n?.type === 'Service') {
      return invalidateServiceReference(n, oldLabel);
    }
    if (n?.type === 'Ingress') {
      return invalidateIngressReference(n, oldLabel);
    }
    if (n?.type === 'StatefulSet' && n.data?.serviceName === oldLabel) {
      return {
        ...n,
        data: {
          ...n.data,
          serviceName: '',
        },
      };
    }
    return n;
  });
};

export const renameServiceReference = (n: Node, oldLabel: string, newLabel: string): Node => {
  const rawIngressTargets = n.data?.ingressTargets as string[] | undefined;
  const hasIngressMatch = Array.isArray(rawIngressTargets) && rawIngressTargets.includes(oldLabel);
  const hasSelectorMatch = n.data?.selector === oldLabel;

  if (!hasIngressMatch && !hasSelectorMatch) return n;

  const updatedIngressTargets = Array.isArray(rawIngressTargets)
    ? rawIngressTargets.map((item) => (item === oldLabel ? newLabel : item))
    : undefined;

  let nextSelector = (n.data?.selector as string) || '';
  if (hasSelectorMatch) {
    nextSelector = newLabel;
  } else if (updatedIngressTargets && updatedIngressTargets.length > 0) {
    nextSelector = updatedIngressTargets[0];
  }

  return {
    ...n,
    data: {
      ...n.data,
      selector: nextSelector,
      ...(hasIngressMatch ? { ingressTargets: updatedIngressTargets } : {}),
    },
  };
};

export const isTargetConnected = (nId: string, targetId: string, edges: Edge[], nodes: Node[]): boolean => {
  const targetAndChildIds = new Set<string>([targetId]);
  for (const node of nodes) {
    if (node.parentId === targetId) {
      targetAndChildIds.add(node.id);
    }
  }
  return edges.some(
    (e) =>
      (e.source === nId && targetAndChildIds.has(e.target)) ||
      (targetAndChildIds.has(e.source) && e.target === nId)
  );
};

export const reconcileRenamedTargetReferences = (
  prevLabel: string,
  newLabel: string,
  targetId: string,
  nodes: Node[],
  edges: Edge[]
): Node[] => {
  if (!prevLabel || !newLabel || prevLabel === newLabel) return nodes;

  return nodes.map((n) => {
    if (n.id === targetId) return n;

    if (n.type === 'Service') {
      if (isTargetConnected(n.id, targetId, edges, nodes)) {
        return renameServiceReference(n, prevLabel, newLabel);
      }
      return invalidateServiceReference(n, prevLabel);
    }
    if (n.type === 'Ingress') {
      return invalidateIngressReference(n, prevLabel);
    }
    if (n.type === 'StatefulSet' && n.data?.serviceName === prevLabel) {
      return {
        ...n,
        data: {
          ...n.data,
          serviceName: newLabel,
        },
      };
    }
    return n;
  });
};

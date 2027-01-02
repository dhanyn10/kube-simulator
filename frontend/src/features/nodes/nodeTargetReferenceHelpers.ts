import type { Edge, Node } from '@xyflow/react';

const invalidateIngressReference = (n: Node, oldLabel: string): Node => {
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

const renameIngressReference = (n: Node, oldLabel: string, newLabel: string): Node => {
  const matchesBackend = n.data?.backendServiceName === oldLabel;
  const rawPaths = n.data?.ingressPaths as any[] | undefined;
  const matchesPaths = Array.isArray(rawPaths) && rawPaths.some((p) => p?.serviceName === oldLabel);

  if (!matchesBackend && !matchesPaths) return n;

  const updatedPaths = Array.isArray(rawPaths)
    ? rawPaths.map((p) => (p?.serviceName === oldLabel ? { ...p, serviceName: newLabel } : p))
    : rawPaths;

  return {
    ...n,
    data: {
      ...n.data,
      ...(matchesBackend ? { backendServiceName: newLabel } : {}),
      ...(matchesPaths ? { ingressPaths: updatedPaths } : {}),
    },
  };
};

const invalidateServiceReference = (n: Node, oldLabel: string): Node => {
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

const renameServiceReference = (n: Node, oldLabel: string, newLabel: string): Node => {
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

const isTargetConnected = (nId: string, targetId: string, edges: Edge[], nodes: Node[]): boolean => {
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

  const isServiceRename = nodes.find((node) => node.id === targetId)?.type === 'Service';

  return nodes.map((n) => {
    if (n.id === targetId) return n;

    if (n.type === 'Service') {
      if (isTargetConnected(n.id, targetId, edges, nodes)) {
        return renameServiceReference(n, prevLabel, newLabel);
      }
      return invalidateServiceReference(n, prevLabel);
    }
    if (n.type === 'Ingress') {
      return isServiceRename
        ? renameIngressReference(n, prevLabel, newLabel)
        : invalidateIngressReference(n, prevLabel);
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

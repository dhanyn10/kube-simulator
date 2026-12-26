import type { Edge, EdgeChange, Node } from '@xyflow/react';
import { safeRandom } from '@/lib/utils';
import { buildLiveEdgeDeletedCommand } from '@/features/terminal/liveCommands';
import { runLiveCommand } from '@/features/terminal/liveCommandPort';

const collectRemovedIngressServices = (
  ingressId: string,
  removedEdges: Edge[],
  allNodes: Node[]
): Set<string> => {
  const labels = new Set<string>();
  for (const edge of removedEdges) {
    if (edge.source !== ingressId) continue;
    const targetNode = allNodes.find((node) => node.id === edge.target);
    if (targetNode?.type === 'Service') {
      labels.add(String(targetNode.data?.label || targetNode.id));
    }
  }
  return labels;
};

const clearRemovedIngressServicesFromPaths = (
  rawPaths: any[] | undefined,
  removedLabels: Set<string>
): any[] | undefined => {
  if (!Array.isArray(rawPaths)) return rawPaths;
  return rawPaths.map((pathItem) => (removedLabels.has(pathItem?.serviceName) ? { ...pathItem, serviceName: '' } : pathItem));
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
  const hasPathsMatch = Array.isArray(rawPaths) && rawPaths.some((pathItem) => removedLabels.has(pathItem?.serviceName));
  const hasBackendMatch = removedLabels.has(currentBackend);

  if (!hasBackendMatch && !hasPathsMatch) return node;

  const updatedPaths = clearRemovedIngressServicesFromPaths(rawPaths, removedLabels);
  const firstRemainingService = Array.isArray(updatedPaths) ? updatedPaths.find((pathItem) => pathItem?.serviceName)?.serviceName : '';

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
  const target = allNodes.find((node) => node.id === targetId);
  if (!target) return false;
  const targetLabel = (target.data?.label as string) || (target.data?.baseName as string) || target.id;
  return targetLabel === currentSelector;
};

const reconcileServiceOnEdgeChange = (
  node: Node,
  nextEdges: Edge[],
  allNodes: Node[]
): Node => {
  const rawIngressTargets = node.data?.ingressTargets as string[] | undefined;
  if (Array.isArray(rawIngressTargets) && rawIngressTargets.length > 0) {
    const remainingTargets = rawIngressTargets.filter((label) =>
      nextEdges.some((edge) => isServiceEdgeMatching(edge, node.id, label, allNodes))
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
    const hasMatch = nextEdges.some((edge) => isServiceEdgeMatching(edge, node.id, currentSelector, allNodes));
    if (!hasMatch) {
      return { ...node, data: { ...node.data, selector: '' } };
    }
  }
  return node;
};

export const reconcileNodeOnEdgeChange = (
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

export const emitRemovedEdgeCommands = (removeChanges: EdgeChange[], nodes: Node[], edges: Edge[]) => {
  for (const removeChange of removeChanges) {
    if (!('id' in removeChange)) continue;
    const removedEdge = edges.find((edge) => edge.id === removeChange.id);
    if (!removedEdge) continue;
    const targetNode = nodes.find((node) => node.id === removedEdge.target);
    const targetLabel = (targetNode?.data?.label as string) || removedEdge.target;
    runLiveCommand(buildLiveEdgeDeletedCommand(targetLabel));
  }
};

export const buildConnectedIngressData = (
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
    const alreadyExists = existingPaths.some((pathItem) => pathItem?.serviceName === targetLabel);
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

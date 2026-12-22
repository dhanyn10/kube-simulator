import { useFlowStore } from '@/store';

const EXCLUDED_EDGES_KEY = 'excludedBackendEdges';

const getBackendServiceNames = (data: any): Set<string> => {
  const names = new Set<string>();
  if (data?.backendServiceName) names.add(String(data.backendServiceName));
  if (Array.isArray(data?.ingressPaths)) {
    data.ingressPaths.forEach((rule: any) => {
      if (rule?.serviceName) names.add(String(rule.serviceName));
    });
  }
  return names;
};

const getBackendServiceIds = (nodes: any[], names: Set<string>): Set<string> =>
  new Set(
    nodes
      .filter((node) => node.type === 'Service' && names.has(node.data?.label || node.id))
      .map((node) => node.id)
  );

const isSameConnection = (edge: any, candidate: any): boolean =>
  edge.source === candidate.source && edge.target === candidate.target;

const sameList = (current: any[], next: any[]): boolean =>
  current.length === next.length && current.every((item, index) => item === next[index]);

const restoreBackendEdges = (edges: any[], stored: any[]) => {
  const restored = stored.filter((edge) => !edges.some((current) => isSameConnection(current, edge)));
  return { edges: [...edges, ...restored], stored: [] as any[] };
};

const removeBackendEdges = (edges: any[], stored: any[], isBackendEdge: (edge: any) => boolean) => {
  const toRemove = edges.filter(
    (edge) => isBackendEdge(edge) && !stored.some((candidate) => candidate.id === edge.id)
  );
  const toRestore = stored.filter(
    (edge) => !isBackendEdge(edge) && !edges.some((current) => isSameConnection(current, edge))
  );
  return {
    edges: [...edges.filter((edge) => !toRemove.some((candidate) => candidate.id === edge.id)), ...toRestore],
    stored: [...stored.filter(isBackendEdge), ...toRemove],
  };
};

/**
 * Deletes or restores the canvas edges between an Ingress and its backend Services
 * to match the "Include in YAML" setting. Deleted edges are kept in node data so
 * enabling the setting can restore them exactly.
 */
export const syncIngressBackendEdges = (
  ingressNode: any,
  data: any,
  includeBackend: boolean
): void => {
  const state = useFlowStore.getState();
  const ingressId = ingressNode?.id;
  if (!ingressId || typeof state.setEdges !== 'function') return;

  const serviceIds = getBackendServiceIds(state.nodes || [], getBackendServiceNames(data));
  const edges = state.edges || [];
  const stored = Array.isArray(data?.[EXCLUDED_EDGES_KEY]) ? data[EXCLUDED_EDGES_KEY] : [];

  const isBackendEdge = (edge: any): boolean => {
    if (edge.source !== ingressId && edge.target !== ingressId) return false;
    const otherId = edge.source === ingressId ? edge.target : edge.source;
    return serviceIds.has(otherId);
  };

  const result = includeBackend
    ? restoreBackendEdges(edges, stored)
    : removeBackendEdges(edges, stored, isBackendEdge);

  if (sameList(edges, result.edges) && sameList(stored, result.stored)) return;
  if (!sameList(edges, result.edges)) state.setEdges(result.edges);
  if (!sameList(stored, result.stored) && typeof state.updateNodeData === 'function') {
    state.updateNodeData(ingressId, { [EXCLUDED_EDGES_KEY]: result.stored });
  }
};

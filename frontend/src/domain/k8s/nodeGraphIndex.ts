/**
 * Shared, reference-cached graph lookup indexes for canvas nodes and edges.
 *
 * Building the index is O(N) once per nodes/edges array reference; every card
 * selector afterwards performs O(1) id lookups and small bucket reads instead
 * of scanning the whole graph. Indices store array positions so in-place node
 * replacements (simulation traffic sync) still resolve to fresh node objects.
 */

export interface GraphNodeLike {
  readonly id: string;
  readonly type?: string;
  readonly parentId?: string;
  readonly data?: any;
}

export interface GraphEdgeLike {
  readonly source: string;
  readonly target: string;
}

export interface NodeGraphIndex<T extends GraphNodeLike = GraphNodeLike> {
  getById(id: string): T | undefined;
  getByType(type: string): readonly T[];
  hasType(type: string): boolean;
  getChildren(parentId: string): readonly T[];
  getNodesByLabel(label: string): readonly T[];
}

export interface EdgeGraphIndex<T extends GraphEdgeLike = GraphEdgeLike> {
  getBySource(id: string): readonly T[];
  getByTarget(id: string): readonly T[];
  getByNode(id: string): readonly T[];
  getFirstBySource(id: string): T | undefined;
  getFirstByNode(id: string): T | undefined;
}

const EMPTY_VALUES: readonly any[] = [];

const appendIndex = <K,>(map: Map<K, number[]>, key: K, index: number): void => {
  const list = map.get(key);
  if (list) {
    list.push(index);
  } else {
    map.set(key, [index]);
  }
};

const getNodeParentId = (node: GraphNodeLike): string | undefined => {
  const rawParentId = node.parentId ?? node.data?.parentId;
  if (rawParentId === undefined || rawParentId === null) return undefined;
  return String(rawParentId);
};

const getNodeLabelKeys = (node: GraphNodeLike): string[] => {
  const keys = new Set<string>();
  if (node.id) keys.add(node.id);
  const label = node.data?.label;
  if (typeof label === 'string' && label) keys.add(label);
  const baseName = node.data?.baseName;
  if (typeof baseName === 'string' && baseName) keys.add(baseName);
  return [...keys];
};

const resolveNodeIndices = <T extends GraphNodeLike>(
  nodes: readonly T[],
  indices: readonly number[] | undefined
): readonly T[] => {
  if (!indices || indices.length === 0) return EMPTY_VALUES;
  const result: T[] = [];
  for (const index of indices) {
    const node = nodes[index];
    if (node) result.push(node);
  }
  return result;
};

const buildNodeGraphIndex = <T extends GraphNodeLike>(nodes: readonly T[]): NodeGraphIndex<T> => {
  const indexById = new Map<string, number>();
  const indicesByType = new Map<string, number[]>();
  const indicesByParentId = new Map<string, number[]>();
  const indicesByLabel = new Map<string, number[]>();
  const types = new Set<string>();

  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (!node) continue;

    indexById.set(node.id, index);
    const type = node.type ?? '';
    if (type) {
      types.add(type);
      appendIndex(indicesByType, type, index);
    }
    const parentId = getNodeParentId(node);
    if (parentId !== undefined) appendIndex(indicesByParentId, parentId, index);
    for (const key of getNodeLabelKeys(node)) {
      appendIndex(indicesByLabel, key, index);
    }
  }

  const getById = (id: string): T | undefined => {
    const cachedIndex = indexById.get(id);
    if (cachedIndex !== undefined) {
      const candidate = nodes[cachedIndex];
      if (candidate?.id === id) return candidate;
    }
    // Fallback for in-place array reorders/additions: refresh the cached position.
    const foundIndex = nodes.findIndex((node) => node?.id === id);
    if (foundIndex === -1) return undefined;
    indexById.set(id, foundIndex);
    return nodes[foundIndex];
  };

  return {
    getById,
    getByType: (type) => resolveNodeIndices(nodes, indicesByType.get(type)),
    hasType: (type) => types.has(type),
    getChildren: (parentId) => resolveNodeIndices(nodes, indicesByParentId.get(String(parentId))),
    getNodesByLabel: (label) => resolveNodeIndices(nodes, indicesByLabel.get(label)),
  };
};

const resolveEdgeIndices = <T extends GraphEdgeLike>(
  edges: readonly T[],
  indices: readonly number[] | undefined
): T[] => {
  if (!indices || indices.length === 0) return [];
  const result: T[] = [];
  for (const index of indices) {
    const edge = edges[index];
    if (edge) result.push(edge);
  }
  return result;
};

const getFirstEdgeByIndices = <T extends GraphEdgeLike>(
  edges: readonly T[],
  indices: readonly number[] | undefined
): T | undefined => {
  if (!indices) return undefined;
  for (const index of indices) {
    const edge = edges[index];
    if (edge) return edge;
  }
  return undefined;
};

const buildEdgeGraphIndex = <T extends GraphEdgeLike>(edges: readonly T[]): EdgeGraphIndex<T> => {
  const indicesBySource = new Map<string, number[]>();
  const indicesByTarget = new Map<string, number[]>();
  const indicesByNode = new Map<string, number[]>();

  for (let index = 0; index < edges.length; index++) {
    const edge = edges[index];
    if (!edge) continue;
    appendIndex(indicesBySource, edge.source, index);
    appendIndex(indicesByTarget, edge.target, index);
    appendIndex(indicesByNode, edge.source, index);
    if (edge.target !== edge.source) appendIndex(indicesByNode, edge.target, index);
  }

  return {
    getBySource: (id) => resolveEdgeIndices(edges, indicesBySource.get(id)),
    getByTarget: (id) => resolveEdgeIndices(edges, indicesByTarget.get(id)),
    getByNode: (id) => resolveEdgeIndices(edges, indicesByNode.get(id)),
    getFirstBySource: (id) => getFirstEdgeByIndices(edges, indicesBySource.get(id)),
    getFirstByNode: (id) => getFirstEdgeByIndices(edges, indicesByNode.get(id)),
  };
};

const EMPTY_NODE_INDEX: NodeGraphIndex = buildNodeGraphIndex<GraphNodeLike>([]);
const EMPTY_EDGE_INDEX: EdgeGraphIndex = buildEdgeGraphIndex<GraphEdgeLike>([]);

const nodeGraphIndexCache = new WeakMap<readonly GraphNodeLike[], NodeGraphIndex<any>>();
const edgeGraphIndexCache = new WeakMap<readonly GraphEdgeLike[], EdgeGraphIndex<any>>();

/** Returns the cached node lookup index for a nodes array reference. */
export const getNodeGraphIndex = <T extends GraphNodeLike>(nodes: readonly T[]): NodeGraphIndex<T> => {
  if (!Array.isArray(nodes)) return EMPTY_NODE_INDEX as NodeGraphIndex<T>;
  const cached = nodeGraphIndexCache.get(nodes);
  if (cached) return cached as NodeGraphIndex<T>;
  const built = buildNodeGraphIndex(nodes);
  nodeGraphIndexCache.set(nodes, built as NodeGraphIndex<any>);
  return built;
};

/** Returns the cached edge lookup index for an edges array reference. */
export const getEdgeGraphIndex = <T extends GraphEdgeLike>(edges: readonly T[]): EdgeGraphIndex<T> => {
  if (!Array.isArray(edges)) return EMPTY_EDGE_INDEX as EdgeGraphIndex<T>;
  const cached = edgeGraphIndexCache.get(edges);
  if (cached) return cached as EdgeGraphIndex<T>;
  const built = buildEdgeGraphIndex(edges);
  edgeGraphIndexCache.set(edges, built as EdgeGraphIndex<any>);
  return built;
};

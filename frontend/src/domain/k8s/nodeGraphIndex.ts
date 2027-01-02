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

interface NodeGraphMaps {
  readonly indexById: Map<string, number>;
  readonly indicesByType: Map<string, number[]>;
  readonly indicesByParentId: Map<string, number[]>;
  readonly indicesByLabel: Map<string, number[]>;
  readonly types: Set<string>;
}

const buildNodeGraphMaps = <T extends GraphNodeLike>(nodes: readonly T[]): NodeGraphMaps => {
  const maps: NodeGraphMaps = {
    indexById: new Map(),
    indicesByType: new Map(),
    indicesByParentId: new Map(),
    indicesByLabel: new Map(),
    types: new Set(),
  };

  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (!node) continue;

    maps.indexById.set(node.id, index);
    const type = node.type ?? '';
    if (type) {
      maps.types.add(type);
      appendIndex(maps.indicesByType, type, index);
    }
    const parentId = getNodeParentId(node);
    if (parentId !== undefined) appendIndex(maps.indicesByParentId, parentId, index);
    for (const key of getNodeLabelKeys(node)) {
      appendIndex(maps.indicesByLabel, key, index);
    }
  }

  return maps;
};

const createNodeGraphIndex = <T extends GraphNodeLike>(
  holder: { nodes: readonly T[] },
  maps: NodeGraphMaps
): NodeGraphIndex<T> => {
  const { indexById, indicesByType, indicesByParentId, indicesByLabel, types } = maps;

  const getById = (id: string): T | undefined => {
    const currentNodes = holder.nodes;
    const cachedIndex = indexById.get(id);
    if (cachedIndex !== undefined) {
      const candidate = currentNodes[cachedIndex];
      if (candidate?.id === id) return candidate;
    }
    // Fallback for in-place array reorders/additions: refresh the cached position.
    const foundIndex = currentNodes.findIndex((node) => node?.id === id);
    if (foundIndex === -1) return undefined;
    indexById.set(id, foundIndex);
    return currentNodes[foundIndex];
  };

  return {
    getById,
    getByType: (type) => resolveNodeIndices(holder.nodes, indicesByType.get(type)),
    hasType: (type) => types.has(type),
    getChildren: (parentId) => resolveNodeIndices(holder.nodes, indicesByParentId.get(String(parentId))),
    getNodesByLabel: (label) => resolveNodeIndices(holder.nodes, indicesByLabel.get(label)),
  };
};

const buildNodeGraphStructureKey = (nodes: readonly GraphNodeLike[]): string => {
  const parts: string[] = [];
  for (const node of nodes) {
    if (!node) {
      parts.push('');
      continue;
    }
    const label = typeof node.data?.label === 'string' ? node.data.label : '';
    const baseName = typeof node.data?.baseName === 'string' ? node.data.baseName : '';
    parts.push([node.id, node.type ?? '', node.parentId ?? node.data?.parentId ?? '', label, baseName].join('\u001f'));
  }
  return parts.join('\u001e');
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

interface StructuralNodeGraphEntry {
  readonly holder: { nodes: readonly GraphNodeLike[] };
  readonly index: NodeGraphIndex<any>;
}

const MAX_STRUCTURAL_INDEX_CACHE = 8;

const EMPTY_NODE_INDEX: NodeGraphIndex = createNodeGraphIndex(
  { nodes: [] },
  buildNodeGraphMaps<GraphNodeLike>([])
);
const EMPTY_EDGE_INDEX: EdgeGraphIndex = buildEdgeGraphIndex<GraphEdgeLike>([]);

const nodeGraphIndexCache = new WeakMap<readonly GraphNodeLike[], NodeGraphIndex<any>>();
const structuralNodeGraphCache = new Map<string, StructuralNodeGraphEntry>();
const edgeGraphIndexCache = new WeakMap<readonly GraphEdgeLike[], EdgeGraphIndex<any>>();

const setBoundedStructuralIndex = (key: string, entry: StructuralNodeGraphEntry): void => {
  if (!structuralNodeGraphCache.has(key) && structuralNodeGraphCache.size >= MAX_STRUCTURAL_INDEX_CACHE) {
    const oldestKey = structuralNodeGraphCache.keys().next().value;
    if (oldestKey !== undefined) structuralNodeGraphCache.delete(oldestKey);
  }
  structuralNodeGraphCache.set(key, entry);
};

/**
 * Returns the cached node lookup index. Arrays with the same structural fields
 * (id, type, parent, label, baseName) reuse the index even when positions or
 * runtime data changed, while still resolving node objects from the latest array.
 */
export const getNodeGraphIndex = <T extends GraphNodeLike>(nodes: readonly T[]): NodeGraphIndex<T> => {
  if (!Array.isArray(nodes)) return EMPTY_NODE_INDEX as NodeGraphIndex<T>;
  const cached = nodeGraphIndexCache.get(nodes);
  if (cached) return cached as NodeGraphIndex<T>;

  const key = buildNodeGraphStructureKey(nodes);
  const structural = structuralNodeGraphCache.get(key);
  if (structural) {
    structural.holder.nodes = nodes;
    nodeGraphIndexCache.set(nodes, structural.index);
    return structural.index as NodeGraphIndex<T>;
  }

  const holder = { nodes };
  const built = createNodeGraphIndex(holder, buildNodeGraphMaps(nodes));
  setBoundedStructuralIndex(key, { holder, index: built });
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

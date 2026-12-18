import type { Node } from '@xyflow/react';

const nodeIndexMapCache = new WeakMap<readonly Node[], Map<string, number>>();

/**
 * Returns a cached id-to-index map for the given nodes array, building it on first use.
 */
const getNodeIndexMap = (nodes: readonly Node[]): Map<string, number> => {
  const cached = nodeIndexMapCache.get(nodes);
  if (cached) return cached;

  const indexMap = new Map<string, number>();
  for (let i = 0; i < nodes.length; i++) {
    indexMap.set(nodes[i].id, i);
  }
  nodeIndexMapCache.set(nodes, indexMap);
  return indexMap;
};

/**
 * Finds a node by id using a cached index map for O(1) lookups.
 *
 * The indexed entry is validated against the requested id before returning,
 * and missing or stale entries fall back to a linear scan so in-place array
 * mutations (e.g. simulation traffic sync) never yield stale nodes.
 *
 * @param nodes - Canvas nodes array.
 * @param id - Node id to look up.
 * @returns The matching node, or `undefined` when not present.
 */
export const findNodeById = (nodes: readonly Node[], id: string): Node | undefined => {
  const indexMap = getNodeIndexMap(nodes);
  const index = indexMap.get(id);
  if (index !== undefined) {
    const candidate = nodes[index];
    if (candidate?.id === id) return candidate;
  }

  const foundIndex = nodes.findIndex((node) => node.id === id);
  if (foundIndex === -1) return undefined;

  indexMap.set(id, foundIndex);
  return nodes[foundIndex];
};

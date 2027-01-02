/**
 * Cached selector lookup index shared by the simulation reachability engine.
 *
 * Precomputes namespace per node, workload nodes by selector label (sanitized,
 * including controller labels for child pods), and each workload's selector
 * label set so selector matching is O(1) instead of scanning/normalizing per
 * call. Cached by nodes array reference and node map so graph revisions that
 * only change runtime metrics reuse the same index.
 */

import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import { collectWorkloadSelectorLabels } from './serviceSelectorResolver';

export interface SelectorIndexNode {
  readonly id: string;
  readonly type?: string;
  readonly parentId?: string;
  readonly data?: Record<string, any>;
}

type NodeLookup = ReadonlyMap<string, any>;

export interface SelectorIndex {
  readonly workloads: readonly SelectorIndexNode[];
  getNamespace(nodeId: string): string | undefined;
  getWorkloadsByLabel(label: string): readonly SelectorIndexNode[];
  workloadMatchesSelector(workload: SelectorIndexNode, selector: string): boolean;
}

const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

const appendWorkloadLabel = (
  map: Map<string, SelectorIndexNode[]>,
  label: string,
  node: SelectorIndexNode
): void => {
  const bucket = map.get(label);
  if (bucket) {
    bucket.push(node);
  } else {
    map.set(label, [node]);
  }
};

const buildSelectorIndex = (nodeMap: NodeLookup): SelectorIndex => {
  const namespaces = new Map<string, string>();
  const workloadsByLabel = new Map<string, SelectorIndexNode[]>();
  const workloadLabelsById = new Map<string, Set<string>>();
  const workloads: SelectorIndexNode[] = [];

  for (const node of nodeMap.values()) {
    const id = String(node.id);
    namespaces.set(id, resolveNodeNamespace(node, [], nodeMap));
    if (!WORKLOAD_TYPES.has(node.type || '')) continue;

    workloads.push(node);
    const labels = collectWorkloadSelectorLabels(node, nodeMap);
    workloadLabelsById.set(id, labels);
    for (const label of labels) {
      appendWorkloadLabel(workloadsByLabel, label, node);
    }
  }

  return {
    workloads,
    getNamespace: (nodeId) => namespaces.get(String(nodeId)),
    getWorkloadsByLabel: (label) => workloadsByLabel.get(label) ?? [],
    workloadMatchesSelector: (workload, selector) => {
      const labels =
        workloadLabelsById.get(String(workload.id)) ?? collectWorkloadSelectorLabels(workload, nodeMap);
      return labels.has(selector);
    },
  };
};

const nodeMapFromNodes = (nodes: readonly any[]): Map<string, any> => {
  const nodeMap = new Map<string, any>();
  for (const node of nodes) {
    if (node) nodeMap.set(String(node.id), node);
  }
  return nodeMap;
};

const selectorIndexByNodes = new WeakMap<readonly any[], SelectorIndex>();
const selectorIndexByNodeMap = new WeakMap<NodeLookup, SelectorIndex>();

/** Returns the cached selector index, preferring the nodes-array cache. */
export const getSelectorIndex = (
  nodes?: readonly any[] | null,
  nodeMap?: NodeLookup
): SelectorIndex => {
  if (Array.isArray(nodes)) {
    const cachedByNodes = selectorIndexByNodes.get(nodes);
    if (cachedByNodes) return cachedByNodes;
  }
  if (nodeMap) {
    const cachedByMap = selectorIndexByNodeMap.get(nodeMap);
    if (cachedByMap) {
      if (Array.isArray(nodes)) selectorIndexByNodes.set(nodes, cachedByMap);
      return cachedByMap;
    }
    const built = buildSelectorIndex(nodeMap);
    if (Array.isArray(nodes)) selectorIndexByNodes.set(nodes, built);
    selectorIndexByNodeMap.set(nodeMap, built);
    return built;
  }
  const built = buildSelectorIndex(nodeMapFromNodes(nodes ?? []));
  if (Array.isArray(nodes)) selectorIndexByNodes.set(nodes, built);
  return built;
};

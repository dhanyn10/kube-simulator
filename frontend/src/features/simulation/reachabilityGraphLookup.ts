import { Node, Edge } from '@xyflow/react';
import {
  WORKLOAD_ATTACHMENT_TYPES,
  type SelectorLookup,
} from './reachabilitySelectorHelpers';
import { getSelectorIndex, type SelectorIndex } from '@/lib/serviceSelectorIndex';

/** Node/edge lookup tables shared by reachability traversal and health evaluation. */
export interface PreparedReachabilityGraph extends SelectorLookup {
  readonly nodeMap: Map<string, Node>;
  readonly incomingByTarget: Map<string, Edge[]>;
  readonly selectorIndex: SelectorIndex;
  readonly resolvedServiceSelectors: Map<string, string>;
  readonly childPodsByParent: Map<string, Node[]>;
  readonly workloadCandidates: Node[];
  readonly serviceCandidates: Node[];
  readonly hasIngress: boolean;
}

const appendToBucket = <T,>(map: Map<string, T[]>, key: string, value: T): void => {
  const bucket = map.get(key);
  if (bucket) bucket.push(value);
  else map.set(key, [value]);
};

const getPodParentKeys = (node: Node): string[] => {
  const primaryParent = node.parentId ? String(node.parentId) : undefined;
  const dataParent = node.data?.parentId ? String(node.data.parentId) : undefined;
  if (!primaryParent) return dataParent ? [dataParent] : [];
  if (dataParent && dataParent !== primaryParent) return [primaryParent, dataParent];
  return [primaryParent];
};

const indexChildPod = (node: Node, childPodsByParent: Map<string, Node[]>): void => {
  if (node.type !== 'Pod') return;
  for (const key of getPodParentKeys(node)) {
    appendToBucket(childPodsByParent, key, node);
  }
};

const indexIncomingEdges = (
  edgeMap: Map<string, Edge[]> | undefined,
  incomingByTarget: Map<string, Edge[]>
): void => {
  if (!edgeMap) return;
  for (const edges of edgeMap.values()) {
    for (const edge of edges) appendToBucket(incomingByTarget, String(edge.target), edge);
  }
};

/** Resolves child pods of a controller, using prepared lookup tables when available. */
export const getChildPodNodes = (
  node: Node,
  nodes: Node[],
  prepared?: PreparedReachabilityGraph
): Node[] =>
  prepared
    ? (prepared.childPodsByParent.get(String(node.id)) || [])
    : nodes.filter(
        candidate =>
          candidate.type === 'Pod' &&
          (String(candidate.parentId) === String(node.id) || String(candidate.data?.parentId) === String(node.id))
      );

/** Builds node/edge lookup tables once for a reachability pass. */
export const buildReachabilityGraph = (
  nodes: Node[],
  edgeMap?: Map<string, Edge[]>
): PreparedReachabilityGraph => {
  const nodeMap = new Map<string, Node>();
  const childPodsByParent = new Map<string, Node[]>();
  const incomingByTarget = new Map<string, Edge[]>();
  const workloadCandidates: Node[] = [];
  const serviceCandidates: Node[] = [];
  let hasIngress = false;

  for (const node of nodes) {
    nodeMap.set(String(node.id), node);
    if (WORKLOAD_ATTACHMENT_TYPES.has(node.type || '')) workloadCandidates.push(node);
    if (node.type === 'Service') serviceCandidates.push(node);
    if (node.type === 'Ingress') hasIngress = true;
    indexChildPod(node, childPodsByParent);
  }
  indexIncomingEdges(edgeMap, incomingByTarget);

  return {
    nodeMap,
    incomingByTarget,
    selectorIndex: getSelectorIndex(nodes, nodeMap),
    resolvedServiceSelectors: new Map(),
    childPodsByParent,
    workloadCandidates,
    serviceCandidates,
    hasIngress,
  };
};

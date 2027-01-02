import { Edge, Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { getEdgeGraphIndex, getNodeGraphIndex } from './nodeGraphIndex';
import { resolveEffectiveHpaItem } from './autoscalingOverrides';

/** Creation defaults for a newly attached HPA. Editing never re-applies these. */
export const HPA_DEFAULT_MIN_REPLICAS = 1;
export const HPA_DEFAULT_MAX_REPLICAS = 10;
/** Single CPU target shared by HPA creation, simulation, and monitoring. */
export const HPA_DEFAULT_TARGET_CPU = 50;

export type HpaMetric = 'cpu' | 'memory';

/** Minimal HPA shape needed to decide which workload metrics are active. */
export interface HpaMetricConfig {
  targetCPU?: number;
  targetMemory?: number;
}

type HpaConfigSource = 'attached' | 'connected' | 'node';

export interface ResolvedHpaConfig extends Required<Pick<HpaMetricConfig, 'targetCPU'>> {
  minReplicas: number;
  maxReplicas: number;
  targetMemory?: number;
  source: HpaConfigSource;
  hpaId?: string;
  hpaName?: string;
}

interface ResolvedWorkloadHpaConfigs {
  configs: ResolvedHpaConfig[];
  connectedHpa?: Node;
}

type HpaNodeView = Pick<Node, 'id' | 'type' | 'data'>;

type HpaEdgeView = Pick<Edge, 'source' | 'target'>;

type HpaSourceData = Partial<K8sNodeData> | Record<string, unknown>;

interface HpaReplicaBounds {
  minReplicas: number;
  maxReplicas: number;
}

const positiveNumber = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const positiveInteger = (value: unknown, fallback: number): number => {
  const parsed = Math.floor(positiveNumber(value, fallback));
  return Math.max(1, parsed);
};

/**
 * Resolves safe replica bounds for an HPA definition.
 *
 * Missing, non-numeric, or non-positive values fall back to the shared creation
 * defaults, and `maxReplicas` is clamped so it is never lower than
 * `minReplicas`.
 *
 * @param data - Raw HPA-like source data (attached item, node data, or workload data).
 * @returns Normalized `minReplicas`/`maxReplicas` pair, both integers of at least 1.
 */
export const resolveHpaReplicaBounds = (data?: HpaSourceData): HpaReplicaBounds => {
  const minReplicas = positiveInteger(data?.minReplicas, HPA_DEFAULT_MIN_REPLICAS);
  const maxReplicas = Math.max(minReplicas, positiveInteger(data?.maxReplicas, HPA_DEFAULT_MAX_REPLICAS));
  return { minReplicas, maxReplicas };
};

/**
 * Normalizes stored HPA values. A missing CPU target falls back to the shared
 * default; memory stays optional so a CPU-only HPA never starts scaling on memory.
 */
export const normalizeHpaConfig = (
  data: HpaSourceData | undefined,
  source: HpaConfigSource,
  identity?: { id?: string; name?: string }
): ResolvedHpaConfig => {
  const { minReplicas, maxReplicas } = resolveHpaReplicaBounds(data);
  const targetMemory = Number(data?.targetMemory);
  return {
    minReplicas,
    maxReplicas,
    targetCPU: positiveNumber(data?.targetCPU, HPA_DEFAULT_TARGET_CPU),
    ...(Number.isFinite(targetMemory) && targetMemory > 0 ? { targetMemory } : {}),
    source,
    ...(identity?.id ? { hpaId: identity.id } : {}),
    ...(identity?.name ? { hpaName: identity.name } : {}),
  };
};

const getAttachedHpaItems = (data?: HpaSourceData): any[] => {
  const items = data?.hpas;
  return Array.isArray(items) ? items.filter(Boolean) : [];
};

/**
 * Finds the HPA node that is connected to a workload on the canvas.
 *
 * @param workloadId - ID of the workload (scale target) node.
 * @param nodes - Canvas nodes to search for a candidate HPA.
 * @param edges - Canvas edges used to detect the incoming HPA connection.
 * @returns The connected `HPA` node, or `undefined` when no HPA targets the workload.
 * @remarks Only edges pointing at the workload are considered; the first match wins.
 */
const findConnectedHpaNode = (
  workloadId: string,
  nodes: readonly HpaNodeView[],
  edges: readonly HpaEdgeView[]
): Node | undefined => {
  const nodeIndex = getNodeGraphIndex(nodes);
  const edgeIndex = getEdgeGraphIndex(edges);
  for (const edge of edgeIndex.getByTarget(workloadId)) {
    const sourceNode = nodeIndex.getById(edge.source);
    if (sourceNode?.type === 'HPA') return sourceNode as Node;
  }
  return undefined;
};

/**
 * Single autoscaler resolver used by the simulation, monitoring, and validation.
 *
 * Priority matches layered local configuration: attached HPA profiles are merged
 * with lower profiles overriding upper ones for the same parameter, then a
 * connected HPA node, then legacy replica fields stored directly on the workload.
 */
export const resolveWorkloadHpaConfigs = (
  workload: Pick<Node, 'id'> & { data?: HpaSourceData },
  nodes: readonly HpaNodeView[],
  edges: readonly HpaEdgeView[]
): ResolvedWorkloadHpaConfigs => {
  const data = workload.data;
  const attached = getAttachedHpaItems(data);
  const effectiveAttached = resolveEffectiveHpaItem(attached);
  if (effectiveAttached) {
    return {
      configs: [normalizeHpaConfig(effectiveAttached, 'attached', {
        id: effectiveAttached.id,
        name: effectiveAttached.name,
      })],
    };
  }

  const connectedHpa = findConnectedHpaNode(workload.id, nodes, edges);
  if (connectedHpa) {
    return {
      configs: [normalizeHpaConfig(connectedHpa.data as HpaSourceData, 'connected', { id: connectedHpa.id })],
      connectedHpa,
    };
  }

  const raw = data as Partial<K8sNodeData>;
  if (raw?.minReplicas && raw?.maxReplicas) {
    return { configs: [normalizeHpaConfig(raw, 'node')] };
  }

  return { configs: [] };
};

const workloadTypes = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/**
 * Resolves the single HPA target shown by the monitoring threshold line.
 * Workload resolution runs first so an attached HPA on a scale target wins over
 * an unrelated connected HPA node, matching the simulation's priority.
 */
export const resolvePrimaryHpaTarget = (
  nodes: readonly HpaNodeView[],
  edges: readonly HpaEdgeView[]
): { hasHpa: boolean; targetCPU: number } => {
  for (const node of nodes) {
    if (!workloadTypes.has(String(node.type))) continue;
    const { configs } = resolveWorkloadHpaConfigs(node, nodes, edges);
    if (configs.length > 0) {
      return { hasHpa: true, targetCPU: configs[0].targetCPU };
    }
  }

  // A disconnected HPA node still exists in the cluster monitor even when it
  // has no valid scale target yet.
  const hpaNode = nodes.find((node) => node.type === 'HPA');
  if (hpaNode) {
    return { hasHpa: true, targetCPU: normalizeHpaConfig(hpaNode.data as HpaSourceData, 'connected').targetCPU };
  }

  return { hasHpa: false, targetCPU: HPA_DEFAULT_TARGET_CPU };
};

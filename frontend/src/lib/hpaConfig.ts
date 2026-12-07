import { Edge, Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';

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

export type HpaConfigSource = 'attached' | 'connected' | 'node';

export interface ResolvedHpaConfig extends Required<Pick<HpaMetricConfig, 'targetCPU'>> {
  minReplicas: number;
  maxReplicas: number;
  targetMemory?: number;
  source: HpaConfigSource;
  hpaId?: string;
  hpaName?: string;
}

export interface ResolvedWorkloadHpaConfigs {
  configs: ResolvedHpaConfig[];
  connectedHpa?: Node;
}

type HpaSourceData = Partial<K8sNodeData> | Record<string, unknown> | undefined;

const positiveNumber = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const positiveInteger = (value: unknown, fallback: number): number => {
  const parsed = Math.floor(positiveNumber(value, fallback));
  return Math.max(1, parsed);
};

export const resolveHpaReplicaBounds = (data: HpaSourceData): { minReplicas: number; maxReplicas: number } => {
  const minReplicas = positiveInteger(data?.minReplicas, HPA_DEFAULT_MIN_REPLICAS);
  const maxReplicas = Math.max(minReplicas, positiveInteger(data?.maxReplicas, HPA_DEFAULT_MAX_REPLICAS));
  return { minReplicas, maxReplicas };
};

/**
 * Normalizes stored HPA values. A missing CPU target falls back to the shared
 * default; memory stays optional so a CPU-only HPA never starts scaling on memory.
 */
export const normalizeHpaConfig = (
  data: HpaSourceData,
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

const getAttachedHpaItems = (data: HpaSourceData): any[] => {
  const items = (data as Record<string, any> | undefined)?.hpas;
  return Array.isArray(items) ? items.filter(Boolean) : [];
};

export const findConnectedHpaNode = (
  workloadId: string,
  nodes: readonly Pick<Node, 'id' | 'type' | 'data'>[],
  edges: readonly Pick<Edge, 'source' | 'target'>[]
): Node | undefined => {
  const edge = edges.find(
    (candidate) =>
      candidate.target === workloadId &&
      nodes.find((node) => node.id === candidate.source)?.type === 'HPA'
  );
  return edge ? nodes.find((node) => node.id === edge.source) as Node | undefined : undefined;
};

/**
 * Single autoscaler resolver used by the simulation, monitoring, and validation.
 *
 * Priority matches Kubernetes-style local configuration: every attached HPA item
 * first, then a connected HPA node, then legacy replica fields stored directly on
 * the workload. Every configured HPA is returned so multi-HPA workloads are not
 * silently reduced to `hpas[0]`.
 */
export const resolveWorkloadHpaConfigs = (
  workload: Pick<Node, 'id'> & { data?: HpaSourceData },
  nodes: readonly Pick<Node, 'id' | 'type' | 'data'>[],
  edges: readonly Pick<Edge, 'source' | 'target'>[]
): ResolvedWorkloadHpaConfigs => {
  const data = workload.data;
  const attached = getAttachedHpaItems(data);
  if (attached.length > 0) {
    return {
      configs: attached.map((item) => normalizeHpaConfig(item, 'attached', { id: item.id, name: item.name })),
    };
  }

  const connectedHpa = findConnectedHpaNode(workload.id, nodes, edges);
  if (connectedHpa) {
    return {
      configs: [normalizeHpaConfig(connectedHpa.data as HpaSourceData, 'connected', { id: connectedHpa.id })],
      connectedHpa,
    };
  }

  const raw = data as Partial<K8sNodeData> | undefined;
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
  nodes: readonly Pick<Node, 'id' | 'type' | 'data'>[],
  edges: readonly Pick<Edge, 'source' | 'target'>[]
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

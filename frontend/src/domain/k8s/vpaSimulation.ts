/**
 * Recommendation-only VPA simulation step.
 *
 * Records observed usage for workloads that have a VPA (attached profile or a
 * connected VPA node) and writes the derived recommendation onto the workload's
 * runtime fields for display. It never mutates cpuRequest/memoryRequest.
 */

import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { SimulationContext, updateNodeData } from '@/domain/k8s/simulationContext';
import {
  formatRecommendedCpu,
  formatRecommendedMemory,
  getVpaSamples,
  recommendFromSamples,
  recordVpaSample,
} from './vpaRecommendation';
import { scheduleVpaHistoryPersist } from './vpaHistoryStorage';

/** How often (in ticks) the recommendation is recomputed and written to node data. */
const VPA_RECOMMENDATION_UPDATE_INTERVAL = 5;

const VPA_SCALE_TARGET_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const resolveOtherNodeId = (edge: { source: string; target: string }, nodeId: string): string | null => {
  if (edge.source === nodeId) return edge.target;
  if (edge.target === nodeId) return edge.source;
  return null;
};

const hasConnectedVpaNode = (depId: string, ctx: SimulationContext): boolean => {
  const nodes = ctx.nodes ?? ctx.updatedNodes ?? [];
  const edges = ctx.edges ?? [];
  return edges.some((edge) => {
    const otherId = resolveOtherNodeId(edge, depId);
    if (!otherId) return false;
    return nodes.find((node) => node.id === otherId)?.type === 'VPA';
  });
};

/** True when the workload should receive VPA recommendations. */
export const hasVpaTarget = (dep: Node, ctx: SimulationContext): boolean => {
  if (!VPA_SCALE_TARGET_TYPES.has(dep.type || '')) return false;
  const data = dep.data as K8sNodeData;
  if (Array.isArray(data.vpas) && data.vpas.length > 0) return true;
  return hasConnectedVpaNode(dep.id, ctx);
};

/**
 * Records a usage sample and, every few ticks, updates the workload's
 * recommendation display fields. Returns true when node data changed.
 */
export const handleVpaRecommendation = (
  dep: Node,
  ctx: SimulationContext,
  cpuMilli: number,
  memMiB: number
): boolean => {
  if (!hasVpaTarget(dep, ctx)) return false;

  recordVpaSample(dep.id, { t: ctx.ticks, cpuMilli, memMiB });
  scheduleVpaHistoryPersist();

  if (ctx.ticks % VPA_RECOMMENDATION_UPDATE_INTERVAL !== 0) return false;

  const recommendation = recommendFromSamples(getVpaSamples(dep.id), ctx.ticks);
  const nextCpu = formatRecommendedCpu(recommendation.cpuMilli);
  const nextMemory = formatRecommendedMemory(recommendation.memMiB);

  const data = dep.data as K8sNodeData;
  const runtime = ctx.runtimeStore?.get(dep.id);
  const previousCpu = runtime?.vpaRecommendedCpu ?? data.vpaRecommendedCpu;
  const previousMemory = runtime?.vpaRecommendedMemory ?? data.vpaRecommendedMemory;
  const previousSamples = runtime?.vpaSampleCount ?? data.vpaSampleCount;
  if (
    previousCpu === nextCpu &&
    previousMemory === nextMemory &&
    previousSamples === recommendation.samples
  ) {
    return false;
  }

  const patch = {
    vpaRecommendedCpu: nextCpu,
    vpaRecommendedMemory: nextMemory,
    vpaSampleCount: recommendation.samples,
  };
  if (ctx.runtimeStore) {
    ctx.runtimeStore.set(dep.id, patch);
    return true;
  }
  return updateNodeData(ctx, dep.id, patch);
};

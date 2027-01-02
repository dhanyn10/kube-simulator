/**
 * VPA simulation step.
 *
 * Records observed usage for workloads with a VPA (attached profile or connected
 * VPA node), computes recommendations, and applies them to runtime requests
 * according to the effective VPA updateMode:
 * - Off: recommendation only.
 * - Initial: applies once when no applied request exists yet (new-pod semantics).
 * - Recreate / Auto: applies recommendation changes continuously.
 */

import { Node } from '@xyflow/react';
import { K8sNodeData, VpaUpdateMode } from '@/types';
import { SimulationContext, updateNodeData } from '@/domain/k8s/simulationContext';
import { resolveEffectiveVpaItem } from '@/domain/k8s/autoscalingOverrides';
import {
  getNodeResourceLimitItem,
  parseCpuQuantity,
  parseMemoryQuantity,
} from '@/domain/k8s/resourceLimitItems';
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
const VPA_UPDATE_MODES = new Set<VpaUpdateMode>(['Off', 'Initial', 'Recreate', 'Auto']);

interface VpaTargetInfo {
  updateMode: VpaUpdateMode;
}

interface VpaRecommendation {
  cpuMilli: number;
  memMiB: number;
  samples: number;
}

interface AppliedRequestPatch {
  appliedChanged: boolean;
  patch?: {
    vpaAppliedCpuRequest: string;
    vpaAppliedMemoryRequest: string;
  };
}

const normalizeUpdateMode = (value: unknown): VpaUpdateMode =>
  VPA_UPDATE_MODES.has(value as VpaUpdateMode) ? (value as VpaUpdateMode) : 'Off';

const resolveOtherNodeId = (edge: { source: string; target: string }, nodeId: string): string | null => {
  if (edge.source === nodeId) return edge.target;
  if (edge.target === nodeId) return edge.source;
  return null;
};

const findConnectedVpaNode = (depId: string, ctx: SimulationContext): Node | undefined => {
  const nodes = ctx.nodes ?? ctx.updatedNodes ?? [];
  const edges = ctx.edges ?? [];
  for (const edge of edges) {
    const otherId = resolveOtherNodeId(edge, depId);
    if (!otherId) continue;
    const otherNode = nodes.find((node) => node.id === otherId);
    if (otherNode?.type === 'VPA') return otherNode;
  }
  return undefined;
};

const resolveVpaTarget = (dep: Node, ctx: SimulationContext): VpaTargetInfo | null => {
  if (!VPA_SCALE_TARGET_TYPES.has(dep.type || '')) return null;
  const data = dep.data as K8sNodeData;
  const effectiveAttached = resolveEffectiveVpaItem(data.vpas);
  if (effectiveAttached) {
    return { updateMode: normalizeUpdateMode(effectiveAttached.updateMode) };
  }
  const connectedVpa = findConnectedVpaNode(dep.id, ctx);
  if (!connectedVpa) return null;
  return { updateMode: normalizeUpdateMode((connectedVpa.data as K8sNodeData)?.updateMode) };
};

/** True when the workload should receive VPA recommendations. */
export const hasVpaTarget = (dep: Node, ctx: SimulationContext): boolean =>
  resolveVpaTarget(dep, ctx) !== null;

const parseLimit = (
  value: string | undefined,
  parse: (input: string) => { value?: number }
): number | undefined => {
  if (!value) return undefined;
  const parsed = parse(value).value;
  return parsed !== undefined && parsed > 0 ? parsed : undefined;
};

const clampRecommended = (recommended: number, limit?: number): number => {
  if (!limit) return Math.max(1, recommended);
  return Math.max(1, Math.min(recommended, Math.floor(limit)));
};

const resolveAppliedPatch = (
  target: VpaTargetInfo,
  recommendation: VpaRecommendation,
  dep: Node,
  ctx: SimulationContext,
  runtime: ReturnType<NonNullable<SimulationContext['runtimeStore']>['get']>,
): AppliedRequestPatch => {
  if (target.updateMode === 'Off') return { appliedChanged: false };

  const data = dep.data as K8sNodeData;
  const previousCpu = runtime?.vpaAppliedCpuRequest ?? data.vpaAppliedCpuRequest;
  const previousMemory = runtime?.vpaAppliedMemoryRequest ?? data.vpaAppliedMemoryRequest;
  if (target.updateMode === 'Initial' && previousCpu && previousMemory) {
    return { appliedChanged: false };
  }

  const limit = getNodeResourceLimitItem(data, ctx.resourceLimitItems ?? []);
  const cpuLimit = parseLimit(limit?.cpuLimit, parseCpuQuantity);
  const memLimit = parseLimit(limit?.memoryLimit, parseMemoryQuantity);
  const nextCpu = formatRecommendedCpu(clampRecommended(recommendation.cpuMilli, cpuLimit));
  const nextMemory = formatRecommendedMemory(clampRecommended(recommendation.memMiB, memLimit));
  if (nextCpu === previousCpu && nextMemory === previousMemory) {
    return { appliedChanged: false };
  }
  return {
    appliedChanged: true,
    patch: {
      vpaAppliedCpuRequest: nextCpu,
      vpaAppliedMemoryRequest: nextMemory,
    },
  };
};

/**
 * Records a usage sample and, every few ticks, updates the workload's
 * recommendation fields and applies requests according to the VPA updateMode.
 */
export const handleVpaRecommendation = (
  dep: Node,
  ctx: SimulationContext,
  cpuMilli: number,
  memMiB: number
): boolean => {
  const target = resolveVpaTarget(dep, ctx);
  if (!target) return false;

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
  const recommendationChanged =
    previousCpu !== nextCpu ||
    previousMemory !== nextMemory ||
    previousSamples !== recommendation.samples;
  const applied = resolveAppliedPatch(target, recommendation, dep, ctx, runtime);

  if (!recommendationChanged && !applied.appliedChanged) return false;

  const patch: Record<string, any> = {};
  if (recommendationChanged) {
    patch.vpaRecommendedCpu = nextCpu;
    patch.vpaRecommendedMemory = nextMemory;
    patch.vpaSampleCount = recommendation.samples;
  }
  if (applied.patch) {
    Object.assign(patch, applied.patch);
  }
  if (ctx.runtimeStore) {
    ctx.runtimeStore.set(dep.id, patch);
    return true;
  }
  return updateNodeData(ctx, dep.id, patch);
};

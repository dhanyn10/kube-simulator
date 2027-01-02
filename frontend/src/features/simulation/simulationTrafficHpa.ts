import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { SimulationContext, updateNodeData } from './simulationTypes';
import {
  HPA_DEFAULT_TARGET_CPU,
  resolveHpaReplicaBounds,
  resolveWorkloadHpaConfigs,
  type ResolvedHpaConfig,
} from '@/domain/k8s/hpaConfig';
import { getEdgeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

/** Consecutive low-CPU ticks required before HPA removes a replica (~5 simulated minutes). */
export const HPA_SCALE_DOWN_STABILIZATION_TICKS = 5;

const HPA_DEADBAND_RATIO = 0.1;

const desiredForMetric = (
  replicas: number,
  usagePercent: number,
  targetPercent: number,
  minReplicas: number,
  maxReplicas: number
): number => {
  if (targetPercent <= 0) return replicas;

  const ratio = usagePercent / targetPercent;
  if (Math.abs(1 - ratio) <= HPA_DEADBAND_RATIO) return replicas;

  return Math.max(minReplicas, Math.min(maxReplicas, Math.ceil(replicas * ratio)));
};

/**
 * Pure replica formula, matching HPA semantics: compute the desired replicas
 * per configured metric and use the largest one. A missing metric/target is
 * ignored, so existing CPU-only HPAs behave exactly as before.
 * Timing policy (stabilization) is applied by handleHpaScaling, not here.
 */
export const calculateDesiredReplicas = (
  replicas: number,
  cpuPercent: number,
  hpaData: Partial<K8sNodeData>,
  memoryPercent?: number | null
): number => {
  const { minReplicas, maxReplicas } = resolveHpaReplicaBounds(hpaData);

  const desiredCPU = desiredForMetric(
    replicas,
    cpuPercent,
    Number(hpaData.targetCPU) || HPA_DEFAULT_TARGET_CPU,
    minReplicas,
    maxReplicas
  );
  // An unconfigured/absent metric contributes 0 so it does not block a scale-down
  // chosen by the other metric.
  const desiredMemory = memoryPercent == null || !hpaData.targetMemory
    ? 0
    : desiredForMetric(replicas, memoryPercent, hpaData.targetMemory, minReplicas, maxReplicas);

  return Math.max(desiredCPU, desiredMemory);
};

// Multiple HPAs may target the same workload. Kubernetes lets each autoscaler
// compute independently, so the simulation evaluates every resolved HPA and
// uses the largest desired replica count instead of silently ignoring all but
// the first. Resolution itself lives in the shared autoscaler module.
const resolveHpaConfigs = (dep: Node, ctx: SimulationContext): {
  configs: ResolvedHpaConfig[];
  connectedHPA: Node | undefined;
} => {
  const nodes = ctx.nodes ?? ctx.updatedNodes ?? [];
  let edges = ctx.edges ?? [];
  // Keep legacy callers that only populate targetEdgeMap working: merge any
  // incoming edge that is not yet present in the full edge list. Only the
  // workload's own incoming edges need checking, using the cached edge index.
  const incoming = ctx.targetEdgeMap?.get(dep.id) ?? [];
  if (incoming.length > 0) {
    const existingTargetEdges = getEdgeGraphIndex(edges).getByTarget(dep.id);
    const known = new Set(existingTargetEdges.map((edge) => `${edge.source}->${edge.target}`));
    const missing = incoming.filter((edge) => !known.has(`${edge.source}->${edge.target}`));
    if (missing.length > 0) edges = [...edges, ...missing];
  }

  const resolved = resolveWorkloadHpaConfigs(dep, nodes, edges);
  return { configs: resolved.configs, connectedHPA: resolved.connectedHpa };
};

interface StabilizedReplicaDecision {
  desiredReplicas: number;
  lowCpuTicks: number;
  counterChanged: boolean;
}

/**
 * Applies the scale-down stabilization window as a pure decision.
 * lowCpuTicks is the persisted counter name; it now counts consecutive ticks
 * where all configured metrics agree that replicas can be reduced.
 */
const resolveStabilizedReplicas = (
  replicas: number,
  formulaReplicas: number,
  deploymentData: K8sNodeData,
  runtimeLowCpuTicks?: number
): StabilizedReplicaDecision => {
  const wantsScaleDown = formulaReplicas < replicas;
  const previousTicks = typeof runtimeLowCpuTicks === 'number'
    ? runtimeLowCpuTicks
    : Number(deploymentData.lowCpuTicks) || 0;
  const lowCpuTicks = wantsScaleDown ? previousTicks + 1 : 0;
  const isStabilized = lowCpuTicks >= HPA_SCALE_DOWN_STABILIZATION_TICKS;

  return {
    desiredReplicas: wantsScaleDown && !isStabilized ? replicas : formulaReplicas,
    lowCpuTicks,
    counterChanged: lowCpuTicks !== previousTicks,
  };
};

const scaleDeploymentReplicas = (dep: Node, diff: number, ctx: SimulationContext): boolean => {
  const nodeIndex = ctx.nodeIndexMap?.get(dep.id) ?? ctx.updatedNodes.findIndex(node => node.id === dep.id);
  if (nodeIndex === -1) return false;

  const targetNode = ctx.updatedNodes[nodeIndex];
  if (ctx.syncDeployment) {
    const { updatedDeployment, laidOut } = ctx.syncDeployment(targetNode, ctx.updatedNodes, diff, ctx.get);
    const filteredNodes = ctx.updatedNodes.filter(node => node.id !== dep.id && node.parentId !== dep.id);
    ctx.updatedNodes.length = 0;
    ctx.updatedNodes.push(...filteredNodes, updatedDeployment, ...laidOut);
    ctx.nodeIndexMap?.clear();
    return true;
  }

  // Pure standalone replica and child pod scaling without store dependencies
  const currentReplicas = Number(targetNode.data?.replicas) || 1;
  const newReplicas = Math.max(1, currentReplicas + diff);
  const updatedDeployment = {
    ...targetNode,
    data: {
      ...targetNode.data,
      replicas: newReplicas,
    },
  };

  const childPods = ctx.updatedNodes.filter(n => (n.parentId === dep.id || n.data?.parentId === dep.id) && n.type === 'Pod');
  const templatePod = childPods[0];
  let updatedChildPods = [...childPods];

  if (diff > 0 && templatePod) {
    for (let i = 0; i < diff; i++) {
      const newIndex = childPods.length + i;
      const newPodId = `${dep.id}-pod-${newIndex}`;
      updatedChildPods.push({
        ...templatePod,
        id: newPodId,
        parentId: dep.id,
        data: {
          ...templatePod.data,
          parentId: dep.id,
          label: `${templatePod.data?.label || 'pod'}-${newIndex}`,
        },
      });
    }
  } else if (diff < 0) {
    updatedChildPods = updatedChildPods.slice(0, newReplicas);
  }

  const nonChildNodes = ctx.updatedNodes.filter(node => node.id !== dep.id && node.parentId !== dep.id && node.data?.parentId !== dep.id);
  ctx.updatedNodes.length = 0;
  ctx.updatedNodes.push(...nonChildNodes, updatedDeployment, ...updatedChildPods);
  ctx.nodeIndexMap?.clear();
  return true;
};

interface FormulaReplicaResult {
  readonly formulaReplicas: number;
  readonly drivingConfig: ResolvedHpaConfig;
}

const resolveFormulaReplicas = (
  hpaConfigs: ResolvedHpaConfig[],
  replicas: number,
  cpuPercent: number,
  memoryPercent?: number | null
): FormulaReplicaResult => {
  let formulaReplicas = -1;
  let drivingConfig = hpaConfigs[0];
  for (const config of hpaConfigs) {
    const desired = calculateDesiredReplicas(replicas, cpuPercent, config, memoryPercent);
    if (desired > formulaReplicas) {
      formulaReplicas = desired;
      drivingConfig = config;
    }
  }
  return { formulaReplicas, drivingConfig };
};

const writeHpaRuntimeCounter = (depId: string, lowCpuTicks: number, ctx: SimulationContext): boolean => {
  if (ctx.runtimeStore) {
    ctx.runtimeStore.set(depId, { lowCpuTicks });
    return false;
  }
  return updateNodeData(ctx, depId, { lowCpuTicks });
};

const writeConnectedHpaCpu = (
  connectedHPA: Node | undefined,
  cpuPercent: number,
  ctx: SimulationContext
): boolean => {
  if (!connectedHPA) return false;
  const roundedCpu = Math.round(cpuPercent);
  if (ctx.runtimeStore) {
    ctx.runtimeStore.set(connectedHPA.id, { currentCPU: roundedCpu });
    return false;
  }
  return updateNodeData(ctx, connectedHPA.id, { currentCPU: roundedCpu });
};

const logHpaScale = (
  dep: Node,
  replicas: number,
  desiredReplicas: number,
  cpuPercent: number,
  targetCpu: number,
  ctx: SimulationContext
): void => {
  const depLabel = dep.data?.label || dep.id;
  const direction = desiredReplicas > replicas ? 'up' : 'down';
  const logMsg = `[HPA Autoscaler] Scaled ${direction} deployment/${depLabel} from ${replicas} to ${desiredReplicas} replicas (CPU: ${Math.round(cpuPercent)}%, Target: ${targetCpu}%)`;
  ctx.get?.()?.addActivityLog?.(logMsg);
};

/**
 * Evaluates connected HPA parameters and automatically scales workload replicas based on CPU load.
 */
export const handleHpaScaling = (
  dep: Node,
  cpuPercent: number,
  ctx: SimulationContext,
  memoryPercent?: number | null
): boolean => {
  // HPA cannot scale a bare Pod; ignore legacy attachments instead of producing
  // behaviour that would never happen in a real cluster.
  if (dep.type === 'Pod') return false;

  const deploymentData = dep.data as K8sNodeData;
  const { configs: hpaConfigs, connectedHPA } = resolveHpaConfigs(dep, ctx);
  if (hpaConfigs.length === 0) return false;

  const replicas = deploymentData.replicas || 1;
  const { formulaReplicas, drivingConfig } = resolveFormulaReplicas(
    hpaConfigs,
    replicas,
    cpuPercent,
    memoryPercent
  );

  // Real HPA uses a stabilization window before scaling down so a short CPU dip
  // does not remove replicas. Counting consecutive low-CPU ticks is deterministic
  // and reproducible, unlike the previous random coin flip.
  const runtime = ctx.runtimeStore?.get(dep.id);
  const { desiredReplicas, lowCpuTicks, counterChanged } = resolveStabilizedReplicas(
    replicas,
    formulaReplicas,
    deploymentData,
    runtime?.lowCpuTicks
  );

  let hasChanges = false;
  if (counterChanged && writeHpaRuntimeCounter(dep.id, lowCpuTicks, ctx)) {
    hasChanges = true;
  }

  if (desiredReplicas !== replicas) {
    hasChanges = scaleDeploymentReplicas(dep, desiredReplicas - replicas, ctx);
    if (hasChanges) {
      logHpaScale(dep, replicas, desiredReplicas, cpuPercent, drivingConfig.targetCPU, ctx);
    }
  }

  if (writeConnectedHpaCpu(connectedHPA, cpuPercent, ctx)) {
    hasChanges = true;
  }

  return hasChanges;
};

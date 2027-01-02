import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { SimulationContext, emitSimulationLog } from './simulationTypes';
import { checkPvcReadiness } from './simulationPvc';
import { calculateIncomingTraffic, calculateResourceMetrics, handleHpaScaling } from './simulationTraffic';
import { handleOomCrashes } from './simulationRecovery';
import { handleVpaRecommendation } from '@/domain/k8s/vpaSimulation';
import {
  parseConfigMapSettings,
  handleChaosModeSimulation,
  checkPortMismatch,
  logLogLevelStream,
} from './simulationConfigMap';
import { checkSecretSimulationStatus } from './simulationSecret';

export * from './simulationTypes';
export * from './simulationReachability';
export * from './simulationPvc';
export * from './simulationTraffic';
export * from './simulationRecovery';
export {
  parseConfigMapSettings,
  handleChaosModeSimulation,
  checkPortMismatch,
  logLogLevelStream,
} from './simulationConfigMap';
export {
  parseSecretSimulationSettings,
  checkSecretSimulationStatus,
} from './simulationSecret';

/**
 * Checks whether a workload's referenced ConfigMaps exist and are valid during simulation.
 *
 * @param dep - The workload node being simulated.
 * @param ctx - The active simulation context.
 * @returns An error message string if a ConfigMap is missing or invalid, otherwise `null`.
 */
export const checkConfigMapSimulationStatus = (dep: Node, ctx: SimulationContext): { hasChanges: boolean; isBlocked: boolean; effectiveTrafficLimit?: number; requireSecret?: boolean } => {
  const deploymentData = dep.data as K8sNodeData;
  const configMaps = deploymentData.configMaps || [];
  const childPods = dep.type === 'Pod' ? [dep] : (ctx.childPodMap?.get(dep.id) || []);

  const { hasSimulatedFailure, failingCmName, cmPort, maxConnections, logLevel, requireSecret } = parseConfigMapSettings(configMaps);

  const chaosResult = handleChaosModeSimulation(childPods, ctx, hasSimulatedFailure, failingCmName);
  if (chaosResult.isBlocked) {
    return { hasChanges: chaosResult.hasChanges, isBlocked: true };
  }

  const portResult = checkPortMismatch(dep, ctx, cmPort);
  if (portResult.isBlocked) {
    return { hasChanges: chaosResult.hasChanges || portResult.hasChanges, isBlocked: true };
  }

  logLogLevelStream(dep, ctx, logLevel);

  return {
    hasChanges: chaosResult.hasChanges || portResult.hasChanges,
    isBlocked: false,
    effectiveTrafficLimit: maxConnections ?? undefined,
    requireSecret,
  };
};

const handleTrafficThrottling = (
  dep: Node,
  traffic: number,
  limit: number | undefined,
  ctx: SimulationContext
): number => {
  if (!limit || traffic <= limit) return traffic;

  const droppedCount = traffic - limit;
  if (ctx.ticks % 2 === 0) {
    emitSimulationLog(
      ctx,
      'warning',
      `[ConfigMap Capacity Limit] HTTP 503 Service Unavailable: ${droppedCount} req/min dropped on "${dep.data?.label || dep.id}" (MAX_CONNECTIONS=${limit})`,
      'Simulation',
      '[ConfigMap Simulation] Failed to add log'
    );
  }
  return limit;
};

/**
 * Orchestrates complete simulation cycle for workload nodes (ConfigMaps, PVCs, traffic, OOM, and HPAs).
 */
export const processWorkloadSimulation = (dep: Node, ctx: SimulationContext): { hasChanges: boolean } => {
  const cmResult = checkConfigMapSimulationStatus(dep, ctx);
  if (cmResult.isBlocked) return { hasChanges: cmResult.hasChanges };

  const secretResult = checkSecretSimulationStatus(dep, ctx, cmResult.requireSecret);
  if (secretResult.isBlocked) return { hasChanges: cmResult.hasChanges || secretResult.hasChanges };

  const pvcResult = checkPvcReadiness(dep, ctx);
  if (pvcResult.isBlocked) return { hasChanges: pvcResult.hasChanges || cmResult.hasChanges || secretResult.hasChanges };

  const trafficResult = calculateIncomingTraffic(dep, ctx);
  const effectiveTraffic = handleTrafficThrottling(dep, trafficResult.traffic, cmResult.effectiveTrafficLimit, ctx);

  const metricsResult = calculateResourceMetrics(dep, effectiveTraffic, ctx);

  const oomChanged = handleOomCrashes(dep, metricsResult.isOOM, ctx);
  const hpaChanged = handleHpaScaling(dep, metricsResult.cpuPercent, ctx, metricsResult.memoryPercent);
  const vpaChanged = handleVpaRecommendation(dep, ctx, metricsResult.cpuValue, metricsResult.memValue);
  // VPA recommendations are runtime-only when an isolated runtime store is active.
  const vpaStructuralChange = ctx.runtimeStore ? false : vpaChanged;

  return {
    hasChanges: cmResult.hasChanges || secretResult.hasChanges || pvcResult.hasChanges || oomChanged || hpaChanged || vpaStructuralChange,
  };
};

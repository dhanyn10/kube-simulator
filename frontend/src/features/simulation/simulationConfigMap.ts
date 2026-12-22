import { Node, Edge } from '@xyflow/react';
import { K8sNodeData, K8sConfigMapItem } from '@/types';
import { safeRandom } from '@/lib/utils';
import { SimulationContext, updateNodeData, emitSimulationLog } from './simulationTypes';

const parseConfigKeyValuePair = (
  key: string | undefined,
  val: string | undefined,
  cmName: string,
  settings: { hasSimulatedFailure: boolean; failingCmName: string; cmPort: number | null; maxConnections: number | null; logLevel: string; requireSecret: boolean }
) => {
  const keyUpper = key?.trim().toUpperCase();
  const valueTrimmed = val?.trim();
  if (!keyUpper || !valueTrimmed) return;

  if ((keyUpper === 'CHAOS_MODE' && valueTrimmed.toLowerCase() === 'enabled') || (keyUpper === 'SIMULATE_FAILURE' && valueTrimmed.toLowerCase() === 'true')) {
    settings.hasSimulatedFailure = true;
    settings.failingCmName = cmName;
  }
  if (keyUpper === 'PORT' && !Number.isNaN(Number(valueTrimmed))) {
    settings.cmPort = Number(valueTrimmed);
  }
  if (keyUpper === 'MAX_CONNECTIONS' && !Number.isNaN(Number(valueTrimmed))) {
    settings.maxConnections = Number(valueTrimmed);
  }
  if (keyUpper === 'LOG_LEVEL') {
    settings.logLevel = valueTrimmed.toUpperCase();
  }
  if ((keyUpper === 'REQUIRE_SECRET' || keyUpper === 'AUTH_REQUIRED') && valueTrimmed.toLowerCase() === 'true') {
    settings.requireSecret = true;
  }
};

/**
 * Parses ConfigMap entries for simulation parameter overrides like CHAOS_MODE, PORT, MAX_CONNECTIONS, and LOG_LEVEL.
 */
export const parseConfigMapSettings = (configMaps: K8sConfigMapItem[]) => {
  const settings = { hasSimulatedFailure: false, failingCmName: '', cmPort: null as number | null, maxConnections: null as number | null, logLevel: 'INFO', requireSecret: false };

  for (const cm of configMaps) {
    if (!cm.configData) continue;
    for (const kv of cm.configData) {
      parseConfigKeyValuePair(kv.key, kv.value, cm.name, settings);
    }
  }

  return settings;
};

const applyPodSimulatedFailure = (
  pod: Node,
  ctx: SimulationContext,
  failingCmName: string
): boolean => {
  if (pod.data.status === 'crashing') return false;
  if (!updateNodeData(ctx, pod.id, { status: 'crashing', simulatedFailureCM: failingCmName })) {
    return false;
  }
  emitSimulationLog(
    ctx,
    'warning',
    `[ConfigMap Chaos] CHAOS_MODE enabled in ConfigMap "${failingCmName}". Pod "${pod.data.label || pod.id}" set to CrashLoopBackOff!`,
    'Simulation',
    '[ConfigMap Simulation] Failed to add log'
  );
  return true;
};

const applySimulatedFailures = (
  childPods: Node[],
  ctx: SimulationContext,
  failingCmName: string
): boolean => {
  let hasChanges = false;
  for (const pod of childPods) {
    if (applyPodSimulatedFailure(pod, ctx, failingCmName)) {
      hasChanges = true;
    }
  }
  return hasChanges;
};

export const isPodReadyConfigured = (podData: K8sNodeData): boolean => {
  return Boolean(podData.image);
};

const recoverSinglePod = (pod: Node, ctx: SimulationContext): boolean => {
  if (pod.data.status !== 'crashing' || !pod.data.simulatedFailureCM) {
    return false;
  }
  const podData = pod.data as K8sNodeData;
  const nextStatus = isPodReadyConfigured(podData) ? 'ready' : 'pending';
  if (!updateNodeData(ctx, pod.id, { status: nextStatus, simulatedFailureCM: undefined })) {
    return false;
  }
  emitSimulationLog(
    ctx,
    'info',
    `[ConfigMap Recovered] CHAOS_MODE disabled. Pod "${pod.data.label || pod.id}" restored to ${nextStatus}!`,
    'Simulation',
    '[ConfigMap Simulation] Failed to add log'
  );
  return true;
};

const recoverFromSimulatedFailures = (
  childPods: Node[],
  ctx: SimulationContext
): boolean => {
  let hasChanges = false;
  for (const pod of childPods) {
    if (recoverSinglePod(pod, ctx)) {
      hasChanges = true;
    }
  }
  return hasChanges;
};

/**
 * Simulates pod crashes or recoveries based on ConfigMap CHAOS_MODE setting.
 */
export const handleChaosModeSimulation = (
  childPods: Node[],
  ctx: SimulationContext,
  hasSimulatedFailure: boolean,
  failingCmName: string
): { hasChanges: boolean; isBlocked: boolean } => {
  if (hasSimulatedFailure) {
    const hasChanges = applySimulatedFailures(childPods, ctx, failingCmName);
    return { hasChanges, isBlocked: true };
  }

  const hasChanges = recoverFromSimulatedFailures(childPods, ctx);
  return { hasChanges, isBlocked: false };
};

const logPortMismatchError = (
  ctx: SimulationContext,
  sData: K8sNodeData,
  sourceNodeId: string,
  srvTargetPort: number,
  podLabel: string | undefined,
  podId: string,
  cmPort: number
) => {
  emitSimulationLog(
    ctx,
    'error',
    `[ConfigMap Port Mismatch] Connection Refused (HTTP 502): Service "${sData.label || sourceNodeId}" (port ${srvTargetPort}) -> Pod "${podLabel || podId}" (listening on PORT ${cmPort})`,
    'Simulation',
    '[ConfigMap Simulation] Failed to add log'
  );
};

const validateEdgePortMismatch = (
  edge: Edge,
  dep: Node,
  ctx: SimulationContext,
  cmPort: number
): { hasChanges: boolean; isBlocked: boolean } => {
  const sourceNode = ctx.nodeMap?.get(String(edge.source));
  if (sourceNode?.type !== 'Service') return { hasChanges: false, isBlocked: false };

  const sData = sourceNode.data as K8sNodeData;
  const srvTargetPort = Number(sData.targetPort || sData.port || 80);

  if (cmPort !== srvTargetPort) {
    const portErr = `Port Mismatch: Service "${sData.label || sourceNode.id}" targets port ${srvTargetPort}, but container PORT is ${cmPort}`;
    if (edge.data?.validationError !== portErr) {
      edge.data = { ...edge.data, validationError: portErr };
      logPortMismatchError(ctx, sData, sourceNode.id, srvTargetPort, (dep.data as K8sNodeData)?.label, dep.id, cmPort);
    }
    return { hasChanges: true, isBlocked: true };
  }

  if ((edge.data as { validationError?: string } | undefined)?.validationError?.includes('Port Mismatch')) {
    edge.data = { ...edge.data, validationError: undefined };
    return { hasChanges: true, isBlocked: false };
  }

  return { hasChanges: false, isBlocked: false };
};

/**
 * Detects target port mismatches between connecting Service and container PORT setting in ConfigMap.
 */
export const checkPortMismatch = (
  dep: Node,
  ctx: SimulationContext,
  cmPort: number | null
): { hasChanges: boolean; isBlocked: boolean } => {
  if (cmPort === null) return { hasChanges: false, isBlocked: false };

  let hasChanges = false;
  const incomingEdges = ctx.targetEdgeMap?.get(dep.id) || [];

  for (const edge of incomingEdges) {
    const result = validateEdgePortMismatch(edge, dep, ctx, cmPort);
    if (result.hasChanges) hasChanges = true;
    if (result.isBlocked) return { hasChanges: true, isBlocked: true };
  }

  return { hasChanges, isBlocked: false };
};

/**
 * Logs request stream messages to terminal console matching configured ConfigMap LOG_LEVEL.
 */
const getLogMessageForLevel = (logLevel: string, podLabel: string): { type: 'info' | 'warning' | 'error'; message: string } => {
  if (logLevel === 'DEBUG') {
    return { type: 'info', message: `[ConfigMap Log DEBUG] [${podLabel}] Handling request stream - active threads: 8, memory heap: 42MB` };
  }
  if (logLevel === 'WARN') {
    return { type: 'warning', message: `[ConfigMap Log WARN] [${podLabel}] Connection pool threshold > 75%` };
  }
  if (logLevel === 'ERROR') {
    return { type: 'error', message: `[ConfigMap Log ERROR] [${podLabel}] Unhandled internal exception trace in worker process` };
  }
  return { type: 'info', message: `[ConfigMap Log INFO] [${podLabel}] HTTP 200 OK - Processing traffic stream` };
};

/**
 * Logs request stream messages to terminal console matching configured ConfigMap LOG_LEVEL.
 */
export const logLogLevelStream = (dep: Node, ctx: SimulationContext, logLevel: string) => {
  if (ctx.ticks % 3 !== 0 || safeRandom() <= 0.4) return;

  const podLabel = (dep.data as K8sNodeData)?.label || dep.id;
  const { type, message } = getLogMessageForLevel(logLevel, podLabel);
  emitSimulationLog(ctx, type, message, 'App', '[ConfigMap Simulation] Failed to add log');
};

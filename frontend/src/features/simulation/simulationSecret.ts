import { Node } from '@xyflow/react';
import { K8sNodeData, K8sSecretItem } from '@/types';
import { SimulationContext, updateNodeData, emitSimulationLog } from './simulationTypes';
import { isPodReadyConfigured } from './simulationConfigMap';
import { getWorkloadSecretItems } from './simulationConfigConnections';

const isAuthFailureEntry = (key?: string, value?: string): boolean => {
  const k = key?.trim().toUpperCase();
  const v = value?.trim().toLowerCase();
  const isFailureKey = k === 'SIMULATE_FAILURE' || k === 'INVALID_CREDENTIALS' || k === 'FAIL_AUTH';
  const isEnabledVal = v === 'true' || v === 'enabled';
  return isFailureKey && isEnabledVal;
};

const checkSecretHasAuthFailure = (sec: K8sSecretItem): boolean => {
  if (!Array.isArray(sec.secretData)) return false;
  return sec.secretData.some(kv => isAuthFailureEntry(kv.key, kv.value));
};

/**
 * Parses Secret entries for simulation failures like SIMULATE_FAILURE or INVALID_CREDENTIALS.
 */
export const parseSecretSimulationSettings = (secrets: K8sSecretItem[]) => {
  for (const sec of secrets) {
    if (checkSecretHasAuthFailure(sec)) {
      return { hasAuthFailure: true, failingSecretName: sec.name };
    }
  }

  return { hasAuthFailure: false, failingSecretName: '' };
};

const applySecretPodFailure = (
  pod: Node,
  ctx: SimulationContext,
  reason: string,
  logMsg: string
): boolean => {
  let changed = false;
  if (pod.data.status !== 'crashing') {
    if (updateNodeData(ctx, pod.id, { status: 'crashing', simulatedFailureSecret: reason })) {
      changed = true;
    }
  }
  if (ctx.ticks % 3 === 0) {
    emitSimulationLog(ctx, 'warning', logMsg, 'Simulation', '[Secret Simulation] Failed to add log');
  }
  return changed;
};

const applySecretPodFailures = (
  childPods: Node[],
  ctx: SimulationContext,
  reason: string,
  logMsg: string
): boolean => {
  let hasChanges = false;
  for (const pod of childPods) {
    if (applySecretPodFailure(pod, ctx, reason, logMsg)) {
      hasChanges = true;
    }
  }
  return hasChanges;
};

const recoverSinglePodFromSecret = (pod: Node, ctx: SimulationContext): boolean => {
  if (pod.data.status !== 'crashing' || !pod.data.simulatedFailureSecret) {
    return false;
  }
  const podData = pod.data as K8sNodeData;
  const nextStatus = isPodReadyConfigured(podData) ? 'ready' : 'pending';
  if (!updateNodeData(ctx, pod.id, { status: nextStatus, simulatedFailureSecret: undefined })) {
    return false;
  }
  emitSimulationLog(
    ctx,
    'info',
    `[Secret Recovered] Credentials verified. Pod "${pod.data.label || pod.id}" restored to ${nextStatus}!`,
    'Simulation',
    '[Secret Simulation] Failed to add log'
  );
  return true;
};

const recoverSecretPodFailures = (
  childPods: Node[],
  ctx: SimulationContext
): boolean => {
  let hasChanges = false;
  for (const pod of childPods) {
    if (recoverSinglePodFromSecret(pod, ctx)) {
      hasChanges = true;
    }
  }
  return hasChanges;
};

/**
 * Evaluates attached Secret settings and authentication dependencies during runtime simulation.
 */
export const checkSecretSimulationStatus = (
  dep: Node,
  ctx: SimulationContext,
  isSecretRequired = false
): { hasChanges: boolean; isBlocked: boolean } => {
  const deploymentData = dep.data as K8sNodeData;
  const secrets = getWorkloadSecretItems(dep, ctx);
  const childPods = dep.type === 'Pod' ? [dep] : (ctx.childPodMap?.get(dep.id) || []);
  const podLabel = (dep.data?.label as string) || dep.id;

  const { hasAuthFailure, failingSecretName } = parseSecretSimulationSettings(secrets);

  if (hasAuthFailure) {
    const msg = `[Secret Auth Failure] Invalid credentials in Secret "${failingSecretName}". Pod "${podLabel}" failed authentication (CrashLoopBackOff)!`;
    const hasChanges = applySecretPodFailures(childPods, ctx, failingSecretName, msg);
    return { hasChanges, isBlocked: true };
  }

  const mustHaveSecret = isSecretRequired || Boolean(deploymentData.requireSecret);
  if (mustHaveSecret && secrets.length === 0) {
    const msg = `[Secret Required] Workload "${podLabel}" requires an attached Secret for authentication. Pod set to CrashLoopBackOff!`;
    const hasChanges = applySecretPodFailures(childPods, ctx, 'missing_secret', msg);
    return { hasChanges, isBlocked: true };
  }

  const hasChanges = recoverSecretPodFailures(childPods, ctx);
  return { hasChanges, isBlocked: false };
};

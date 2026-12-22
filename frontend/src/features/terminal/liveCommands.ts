/**
 * Pure builders for the live Kube Console commands emitted by store mutations.
 *
 * Building a command string has no side effects, so it belongs in `lib/`. Execution is
 * routed through the `store/handlers/liveCommandPort` port, which keeps the dependency
 * direction `store -> lib` and `activities -> store` instead of `store -> activities`.
 */

import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/features/workload/hpaConfig';

export interface LiveCommandOverrides {
  readonly prevReplicas?: number;
  readonly prevImage?: string;
}

/** A kubectl command string plus optional state overrides to apply after execution. */
export interface LiveCommandRequest {
  readonly cmd: string;
  readonly overrides?: LiveCommandOverrides;
}

const resolveWorkloadKind = (nodeType: string): string =>
  nodeType.toLowerCase() === 'replicaset' ? 'replicaset' : 'deployment';

/**
 * Builds a `kubectl scale` command for a Deployment or ReplicaSet.
 */
export const buildLiveScaleCommand = (
  nodeLabel: string,
  nodeType: string,
  replicas: number,
  prevReplicas?: number
): LiveCommandRequest => ({
  cmd: `kubectl scale ${resolveWorkloadKind(nodeType)}/${nodeLabel} --replicas=${replicas}`,
  overrides: { prevReplicas },
});

/**
 * Builds a `kubectl set image` command for a Deployment, ReplicaSet, or Pod.
 */
export const buildLiveSetImageCommand = (
  nodeLabel: string,
  nodeType: string,
  image: string,
  prevImage?: string
): LiveCommandRequest => {
  const kind = nodeType.toLowerCase() === 'pod' ? 'pod' : 'deployment';
  return {
    cmd: `kubectl set image ${kind}/${nodeLabel} ${nodeLabel}-container=${image}`,
    overrides: { prevImage },
  };
};

/**
 * Builds a `kubectl set resources` command for a Deployment or Pod.
 */
export const buildLiveSetResourcesCommand = (
  nodeLabel: string,
  nodeType: string,
  cpu?: string,
  memory?: string
): LiveCommandRequest => {
  const kind = nodeType.toLowerCase() === 'pod' ? 'pod' : 'deployment';
  const limits: string[] = [];
  if (cpu) limits.push(`cpu=${cpu}`);
  if (memory) limits.push(`memory=${memory}`);
  const limitsStr = limits.length > 0 ? `--limits=${limits.join(',')}` : '';
  return { cmd: `kubectl set resources ${kind}/${nodeLabel} ${limitsStr}`.trim() };
};

/**
 * Builds a `kubectl create configmap` command.
 */
export const buildLiveConfigMapCommand = (
  cmName: string,
  targetLabel?: string
): LiveCommandRequest => ({
  cmd: targetLabel
    ? `kubectl create configmap ${cmName} --from-literal=attachedTo=${targetLabel}`
    : `kubectl create configmap ${cmName}`,
});

/**
 * Builds a `kubectl create secret generic` command.
 */
export const buildLiveSecretCommand = (
  secretName: string,
  type = 'Opaque',
  targetLabel?: string
): LiveCommandRequest => {
  const secretTypeArg = type !== 'Opaque' ? ` --type=${type}` : '';
  const base = `kubectl create secret generic ${secretName}${secretTypeArg}`;
  return { cmd: targetLabel ? `${base} --from-literal=attachedTo=${targetLabel}` : base };
};

/**
 * Builds a `kubectl autoscale` command for an HPA.
 */
export const buildLiveHpaCommand = (
  hpaName: string,
  targetLabel: string,
  minReplicas = HPA_DEFAULT_MIN_REPLICAS,
  maxReplicas = HPA_DEFAULT_MAX_REPLICAS,
  cpuPercent = HPA_DEFAULT_TARGET_CPU
): LiveCommandRequest => ({
  cmd: `kubectl autoscale deployment/${targetLabel} --name=${hpaName} --min=${minReplicas} --max=${maxReplicas} --cpu-percent=${cpuPercent}`,
});

/**
 * Builds a `kubectl create role` command.
 */
export const buildLiveRoleCommand = (
  roleName: string,
  targetLabel?: string
): LiveCommandRequest => ({
  cmd: targetLabel
    ? `kubectl create role ${roleName} --verb=get,list,watch --resource=pods --attached-to=${targetLabel}`
    : `kubectl create role ${roleName} --verb=get,list,watch --resource=pods`,
});

/**
 * Builds a `kubectl create <kind>` command for a newly added node.
 */
export const buildLiveNodeCreatedCommand = (
  nodeType: string,
  nodeLabel: string
): LiveCommandRequest => ({
  cmd: `kubectl create ${nodeType.toLowerCase()} ${nodeLabel}`,
});

/**
 * Builds a `kubectl delete <kind>` command for a removed node.
 */
export const buildLiveNodeDeletedCommand = (
  nodeType: string,
  nodeLabel: string
): LiveCommandRequest => ({
  cmd: `kubectl delete ${nodeType.toLowerCase()} ${nodeLabel}`,
});

/**
 * Builds a `kubectl expose` command for a newly created edge.
 */
export const buildLiveEdgeCreatedCommand = (
  sourceLabel: string,
  targetLabel: string
): LiveCommandRequest => ({
  cmd: `kubectl expose deployment/${sourceLabel} --name=${targetLabel}-svc`,
});

/**
 * Builds a `kubectl delete service` command for a removed edge.
 */
export const buildLiveEdgeDeletedCommand = (targetLabel: string): LiveCommandRequest => ({
  cmd: `kubectl delete service ${targetLabel}-svc`,
});

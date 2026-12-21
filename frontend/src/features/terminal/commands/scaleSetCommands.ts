import { Node } from '@xyflow/react';
import { findNodeByTargetName } from '../log/nodeLookup';
import { CommandContext } from '../commandContext';
import {
  splitWhitespace,
  isAllowedChars,
  isUnsignedInteger,
  parseKindSlashName,
  startsWithKeyword,
} from './commandParsing';

interface ScaleCommandArgs {
  resKind: 'Deployment' | 'ReplicaSet';
  targetName: string;
  replicasNum: number;
}

const parseScaleCommandArgs = (cmd: string): ScaleCommandArgs | null => {
  const tokens = splitWhitespace(cmd);
  if (tokens.length < 4 || !startsWithKeyword(tokens, ['kubectl', 'scale'])) return null;

  const target = parseKindSlashName(tokens[2]);
  if (!target) return null;

  const isReplicaSet = target.kind === 'replicaset' || target.kind === 'rs';
  const isDeployment = target.kind === 'deploy' || target.kind === 'deployment';
  if (!isReplicaSet && !isDeployment) return null;

  const replicasFlag = tokens[3];
  if (replicasFlag.slice(0, 11).toLowerCase() !== '--replicas=') return null;
  const replicasText = replicasFlag.slice(11);
  if (!isUnsignedInteger(replicasText)) return null;

  return {
    resKind: isReplicaSet ? 'ReplicaSet' : 'Deployment',
    targetName: target.name,
    replicasNum: Number.parseInt(replicasText, 10),
  };
};

/**
 * Handles 'kubectl scale deployment/<name> --replicas=<n>' commands.
 *
 * Updates the Deployment/ReplicaSet node on the canvas via `updateNodeData` and logs
 * the previous and new replica counts. Logs NotFound when the target workload isn't found.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, updateNodeData, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleScaleCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const parsed = parseScaleCommandArgs(cmd);
  if (!parsed) return false;

  const { resKind, targetName, replicasNum } = parsed;
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, resKind);

  if (foundNode) {
    const prevReplicas = ctx.overridePrevReplicas ?? (foundNode.data.replicas || 0);
    ctx.updateNodeData(foundNode.id, { replicas: replicasNum });
    const labelKind = resKind === 'ReplicaSet' ? 'replicaset.apps' : 'deployment.apps';
    ctx.addActivityLog(`${labelKind}/${foundNode.data.label || foundNode.id} scaled`);
    ctx.addActivityLog(`[scale] Scaling replicas from ${prevReplicas} to ${replicasNum}...`);
  } else {
    const labelKind = resKind === 'ReplicaSet' ? 'replicaset' : 'deployment';
    ctx.addActivityLog(`Error from server (NotFound): ${labelKind} "${targetName}" not found`);
  }
  return true;
};

const applyPodImageUpdate = (foundNode: Node, targetImage: string, ctx: CommandContext): void => {
  const currentImage = ctx.overridePrevImage || foundNode.data.image || 'nginx:latest';
  ctx.updateNodeData(foundNode.id, { image: targetImage });
  ctx.addActivityLog(`pod/${foundNode.data.label || foundNode.id} image updated`);
  ctx.addActivityLog(`[pod] Container image changed: replacing ${currentImage} with ${targetImage}`);
};

interface SetImageArgs {
  isPod: boolean;
  targetName: string;
  targetImage: string;
}

const parseSetImageArgs = (cmd: string): SetImageArgs | null => {
  const tokens = splitWhitespace(cmd);
  if (tokens.length < 5 || !startsWithKeyword(tokens, ['kubectl', 'set', 'image'])) return null;

  const target = parseKindSlashName(tokens[3]);
  if (!target) return null;

  const isPod = target.kind === 'pod';
  if (!isPod && target.kind !== 'deploy' && target.kind !== 'deployment') return null;

  const spec = tokens[4];
  let targetImage = spec;
  const eq = spec.indexOf('=');
  if (eq > 0) {
    const container = spec.slice(0, eq);
    const imagePart = spec.slice(eq + 1);
    if (imagePart && isAllowedChars(container, '._-')) {
      targetImage = imagePart;
    }
  }
  if (!targetImage || targetImage.startsWith('--')) return null;

  return { isPod, targetName: target.name, targetImage };
};

/**
 * Handles 'kubectl set image (deployment|deploy|pod)/<name> [<container>=]<image>' commands.
 *
 * The image token accepts full image references, including registry hosts with
 * ports (`registry.local:5000/team/app:v1`), uppercase names and digests
 * (`nginx@sha256:...`). Option-like tokens (`--record`) are rejected so a flag
 * is never mistaken for an image.
 *
 * For Deployments it starts a simulated rolling update by writing
 * `rolloutTargetImage`, `originalImage`, `isRollingUpdate`, `rolloutStatus` and
 * the appended `rolloutRevisions` list. For Pods (used by live UI image edits)
 * it replaces `image` in place. Logs a NotFound error when the target isn't on
 * the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, updateNodeData, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleSetImageCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const parsed = parseSetImageArgs(cmd);
  if (!parsed) return false;

  const { isPod, targetName, targetImage } = parsed;
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, isPod ? 'Pod' : 'Deployment');

  if (!foundNode) {
    ctx.addActivityLog(`Error from server (NotFound): ${isPod ? 'pod' : 'deployment'} "${targetName}" not found`);
    return true;
  }

  if (isPod) {
    applyPodImageUpdate(foundNode, targetImage, ctx);
    return true;
  }

  const currentImage = ctx.overridePrevImage || foundNode.data.image || 'nginx:latest';
  const revisions = foundNode.data.rolloutRevisions || [currentImage];
  const newRevisions = [...revisions, targetImage];

  ctx.updateNodeData(foundNode.id, {
    rolloutTargetImage: targetImage,
    originalImage: currentImage,
    isRollingUpdate: true,
    rolloutStatus: `Updating 0/${foundNode.data.replicas || 1} replicas...`,
    rolloutRevisions: newRevisions,
  });

  ctx.addActivityLog(`deployment.apps/${foundNode.data.label || foundNode.id} image updated`);
  ctx.addActivityLog(`[rollout] Rolling update initiated: replacing ${currentImage} with ${targetImage}`);
  return true;
};

const RESOURCE_SET_TARGETS: Record<string, { nodeType: string; display: string }> = {
  deploy: { nodeType: 'Deployment', display: 'deployment.apps' },
  deployment: { nodeType: 'Deployment', display: 'deployment.apps' },
  rs: { nodeType: 'ReplicaSet', display: 'replicaset.apps' },
  replicaset: { nodeType: 'ReplicaSet', display: 'replicaset.apps' },
  statefulset: { nodeType: 'StatefulSet', display: 'statefulset.apps' },
  pod: { nodeType: 'Pod', display: 'pod' },
};

interface ResourceOverrides {
  cpuRequest?: string;
  cpuLimit?: string;
  memoryRequest?: string;
  memoryLimit?: string;
}

type ResourceSuffix = 'Limit' | 'Request';

const RESOURCE_FIELDS: Record<string, Record<ResourceSuffix, keyof ResourceOverrides>> = {
  cpu: { Limit: 'cpuLimit', Request: 'cpuRequest' },
  memory: { Limit: 'memoryLimit', Request: 'memoryRequest' },
};

const getResourceSuffix = (flag: string): ResourceSuffix | null => {
  if (flag === '--limits') return 'Limit';
  if (flag === '--requests') return 'Request';
  return null;
};

const applyResourcePair = (pair: string, suffix: ResourceSuffix, overrides: ResourceOverrides): void => {
  const pairEq = pair.indexOf('=');
  if (pairEq <= 0) return;

  const key = pair.slice(0, pairEq).trim().toLowerCase();
  const value = pair.slice(pairEq + 1).trim();
  if (!value) return;

  const fields = RESOURCE_FIELDS[key];
  if (fields) overrides[fields[suffix]] = value;
};

const parseResourceOverrides = (args: string[]): ResourceOverrides => {
  const overrides: ResourceOverrides = {};
  for (const token of args) {
    const eq = token.indexOf('=');
    if (eq <= 0) continue;

    const suffix = getResourceSuffix(token.slice(0, eq));
    if (!suffix) continue;

    for (const pair of token.slice(eq + 1).split(',')) {
      applyResourcePair(pair, suffix, overrides);
    }
  }
  return overrides;
};

interface SetResourcesArgs {
  target: { nodeType: string; display: string };
  targetName: string;
  args: string[];
}

const parseSetResourcesArgs = (cmd: string): SetResourcesArgs | null => {
  const tokens = splitWhitespace(cmd);
  if (tokens.length < 4 || !startsWithKeyword(tokens, ['kubectl', 'set', 'resources'])) return null;

  const parsed = parseKindSlashName(tokens[3]);
  if (!parsed) return null;

  const target = RESOURCE_SET_TARGETS[parsed.kind];
  if (!target) return null;

  return { target, targetName: parsed.name, args: tokens.slice(4) };
};

/**
 * Handles 'kubectl set resources <kind>/<name> --limits=cpu=...,memory=...'
 * (and `--requests=...`) commands.
 *
 * Updates the matching Pod, Deployment, ReplicaSet or StatefulSet node's
 * cpu/memory request and limit fields, then logs a kubectl-style confirmation
 * or a NotFound error when the target isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, updateNodeData, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleSetResourcesCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const parsed = parseSetResourcesArgs(cmd);
  if (!parsed) return false;

  const { target, targetName, args } = parsed;
  const overrides = parseResourceOverrides(args);
  if (Object.keys(overrides).length === 0) {
    ctx.addActivityLog('error: at least one of --limits or --requests is required');
    return true;
  }

  const foundNode = findNodeByTargetName(ctx.nodes, targetName, target.nodeType);
  if (!foundNode) {
    const kindLabel = target.display.split('.')[0];
    ctx.addActivityLog(`Error from server (NotFound): ${kindLabel} "${targetName}" not found`);
    return true;
  }

  ctx.updateNodeData(foundNode.id, overrides);
  ctx.addActivityLog(`${target.display}/${foundNode.data.label || foundNode.id} resource requirements updated`);
  return true;
};

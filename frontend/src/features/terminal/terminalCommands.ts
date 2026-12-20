import { Node } from '@xyflow/react';
import { syncDeployment } from '@/store/nodeHelpers';
import { extractAttachedResources, findNodeByTargetName, getPodDisplayStatus, printNodeEnvironment, printContainerEnv } from './terminalLogUtils';
import { APP_VERSION, getNextMinorVersion } from '@/constants/config';
import { K8sNodeData } from '@/types';
import { DEFAULT_LOCAL_INGRESS_HOST } from '@/lib/utils';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/lib/hpaConfig';

const getNodeData = (node: Node): K8sNodeData => (node.data ?? {}) as K8sNodeData;

export interface CommandContext {
  cmd: string;
  cmdLower: string;
  nodes: Node[];
  isSimulating: boolean;
  updateNodeData: (id: string, data: any) => void;
  addActivityLog: (line: string) => void;
  deleteNodes: (nodes: Node[]) => void;
  getStoreState: () => any;
  setStoreState: (state: any) => void;
  overridePrevReplicas?: number;
  overridePrevImage?: string;
  /** True when the command mirrors a canvas/UI change the store already applied. */
  liveSync?: boolean;
}

const processAdminPasswordEntry = (cmd: string, ctx: CommandContext): boolean => {
  const enteredPassword = cmd.trim();
  const validPasswords = ['kubesim123', 'admin', 'admin123'];
  if (validPasswords.includes(enteredPassword)) {
    ctx.addActivityLog(`[Secret Mode Unlocked!] Admin privileges authenticated.`);
    ctx.addActivityLog(`Type "help" to view all available commands including secret CLI tools.`);
    ctx.setStoreState({ isAdminAuthenticated: true, isAwaitingAdminPassword: false });
  } else {
    ctx.addActivityLog(`[Access Denied] Incorrect password.`);
    ctx.setStoreState({ isAwaitingAdminPassword: false });
  }
  return true;
};

const getResourceGroup = (type: string) => {
  if (type === 'Deployment' || type === 'ReplicaSet') return '.apps';
  if (type === 'Ingress') return '.networking.k8s.io';
  if (type === 'HPA') return '.autoscaling';
  return '';
};

/**
 * Handles 'kubectl apply -f <file>' commands.
 *
 * Logs the resources of matching types found on the canvas (Deployment, ReplicaSet, Pod,
 * Service, Ingress, HPA, PVC, ConfigMap, Secret) without modifying them; a manifest with
 * no recognized resources logs "No resources defined in the manifest."
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleApplyCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+apply\s+-f\s+(\S+)/i.exec(cmd.trim());
  if (!match) return false;

  const k8sResources = ctx.nodes.filter(n =>
    ['Deployment', 'ReplicaSet', 'Pod', 'Service', 'Ingress', 'HPA', 'PVC', 'ConfigMap', 'Secret'].includes(n.type)
  );

  if (k8sResources.length > 0) {
    k8sResources.forEach(n => {
      const typeLower = n.type.toLowerCase();
      const group = getResourceGroup(n.type);
      const label = n.data?.label || n.id;
      ctx.addActivityLog(`${typeLower}${group}/${label} created`);
    });
  } else {
    ctx.addActivityLog(`No resources defined in the manifest.`);
  }

  ctx.addActivityLog(`$ kubectl get pods -w`);
  ctx.addActivityLog(`${"NAME".padEnd(38)} READY   STATUS              RESTARTS   AGE`);

  return true;
};

/**
 * Handles 'kubectl get secrets' (also matches the singular `secret`).
 *
 * Prints a NAME/TYPE/DATA/ATTACHED TO/CREATED AT table for every secret attached
 * to a canvas node, and logs a hint when none exist.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleGetSecretsCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+get\s+(secrets?)\b/i.exec(cmd.trim());
  if (!match) return false;

  const attached = extractAttachedResources<any>(ctx.nodes, 'secrets');
  if (attached.length === 0) {
    ctx.addActivityLog('No secrets found on the canvas.');
    return true;
  }

  ctx.addActivityLog(`${"NAME".padEnd(30)} TYPE                      DATA   ATTACHED TO           CREATED AT`);
  attached.forEach(({ item: s, ownerLabel }) => {
    const dataCount = Array.isArray(s.secretData) ? s.secretData.length : 0;
    const type = s.type || 'Opaque';
    ctx.addActivityLog(`${String(s.name).padEnd(30)} ${String(type).padEnd(25)} ${String(dataCount).padEnd(6)} ${String(ownerLabel).padEnd(21)} 2m ago`);
  });
  return true;
};

/**
 * Handles 'kubectl describe secret [<name>]' (singular or plural form).
 *
 * Without a name, prints a short summary block per attached secret. With a name,
 * matches it case-insensitively against each secret's `name` or `id` and prints
 * its metadata plus the size in bytes of each data key; logs a NotFound error
 * when no secret matches.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDescribeSecretCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+describe\s+(secrets?)(?:\s+([a-z0-9-]+))?/i.exec(cmd.trim());
  if (!match) return false;

  const targetName = match[2] ? match[2].toLowerCase() : '';
  const attached = extractAttachedResources<any>(ctx.nodes, 'secrets');

  if (!targetName) {
    if (attached.length === 0) {
      ctx.addActivityLog('No secrets found on the canvas.');
      return true;
    }
    attached.forEach(({ item: sec, ownerLabel }) => {
      ctx.addActivityLog(`Name:         ${sec.name}`);
      ctx.addActivityLog(`Namespace:    default`);
      ctx.addActivityLog(`Type:         ${sec.type || 'Opaque'}`);
      ctx.addActivityLog(`Attached To:  ${ownerLabel}`);
      ctx.addActivityLog(`---`);
    });
    return true;
  }

  let foundSecret: { name: string; type: string; owner: string; secretData: any[] } | null = null;

  ctx.nodes.forEach((n) => {
    if (Array.isArray(n.data?.secrets)) {
      n.data.secrets.forEach((s: any) => {
        if (s.name.toLowerCase() === targetName || s.id?.toLowerCase() === targetName) {
          foundSecret = { name: s.name, type: s.type || 'Opaque', owner: getNodeData(n).label || n.id, secretData: s.secretData || [] };
        }
      });
    }
  });

  if (foundSecret) {
    const sec = foundSecret as { name: string; type: string; owner: string; secretData: any[] };
    ctx.addActivityLog(`Name:         ${sec.name}`);
    ctx.addActivityLog(`Namespace:    default`);
    ctx.addActivityLog(`Type:         ${sec.type}`);
    ctx.addActivityLog(`Attached To:  ${sec.owner}`);
    ctx.addActivityLog(`Data`);
    ctx.addActivityLog(`====`);
    if (sec.secretData.length === 0) {
      ctx.addActivityLog(`<none>`);
    } else {
      sec.secretData.forEach((kv: any) => {
        const valSizeStr = kv.value ? `${kv.value.length} bytes` : '0 bytes';
        ctx.addActivityLog(`${kv.key}: ${valSizeStr}`);
      });
    }
  } else {
    ctx.addActivityLog(`Error from server (NotFound): secret "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl get configmaps' (also matches `configmap` and `cm`).
 *
 * Prints a NAME/DATA/ATTACHED TO/CREATED AT table for every configmap attached
 * to a canvas node, and logs a hint when none exist.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleGetConfigMapsCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+get\s+(configmaps?|cm)\b/i.exec(cmd.trim());
  if (!match) return false;

  const attached = extractAttachedResources<any>(ctx.nodes, 'configMaps');
  if (attached.length === 0) {
    ctx.addActivityLog('No configmaps found on the canvas.');
    return true;
  }

  ctx.addActivityLog(`${"NAME".padEnd(30)} DATA   ATTACHED TO           CREATED AT`);
  attached.forEach(({ item: cm, ownerLabel }) => {
    const dataCount = Array.isArray(cm.configData) ? cm.configData.length : 0;
    ctx.addActivityLog(`${String(cm.name).padEnd(30)} ${String(dataCount).padEnd(6)} ${String(ownerLabel).padEnd(21)} 2m ago`);
  });
  return true;
};

/**
 * Handles 'kubectl describe configmap [<name>]' (also `configmaps` and `cm`).
 *
 * Without a name, prints a short summary block per attached configmap. With a
 * name, matches it case-insensitively against each configmap's `name` or `id`
 * and prints each key/value pair under a `Data` section; logs a NotFound error
 * when no configmap matches.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDescribeConfigMapCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+describe\s+(configmaps?|cm)(?:\s+([a-z0-9-]+))?/i.exec(cmd.trim());
  if (!match) return false;

  const targetName = match[2] ? match[2].toLowerCase() : '';
  const attached = extractAttachedResources<any>(ctx.nodes, 'configMaps');

  if (!targetName) {
    if (attached.length === 0) {
      ctx.addActivityLog('No configmaps found on the canvas.');
      return true;
    }
    attached.forEach(({ item: cm, ownerLabel }) => {
      ctx.addActivityLog(`Name:         ${cm.name}`);
      ctx.addActivityLog(`Namespace:    default`);
      ctx.addActivityLog(`Attached To:  ${ownerLabel}`);
      ctx.addActivityLog(`---`);
    });
    return true;
  }

  let foundCM: { name: string; owner: string; configData: any[] } | null = null;

  ctx.nodes.forEach((n) => {
    if (Array.isArray(n.data?.configMaps)) {
      n.data.configMaps.forEach((cm: any) => {
        if (cm.name.toLowerCase() === targetName || cm.id?.toLowerCase() === targetName) {
          foundCM = { name: cm.name, owner: getNodeData(n).label || n.id, configData: cm.configData || [] };
        }
      });
    }
  });

  if (foundCM) {
    const cm = foundCM as { name: string; owner: string; configData: any[] };
    ctx.addActivityLog(`Name:         ${cm.name}`);
    ctx.addActivityLog(`Namespace:    default`);
    ctx.addActivityLog(`Attached To:  ${cm.owner}`);
    ctx.addActivityLog(`Data`);
    ctx.addActivityLog(`====`);
    if (cm.configData.length === 0) {
      ctx.addActivityLog(`<none>`);
    } else {
      cm.configData.forEach((kv: any) => {
        ctx.addActivityLog(`${kv.key}:`);
        ctx.addActivityLog(`----`);
        ctx.addActivityLog(`${kv.value}`);
      });
    }
  } else {
    ctx.addActivityLog(`Error from server (NotFound): configmap "${targetName}" not found`);
  }
  return true;
};

const compareVersions = (v1: string, v2: string): number => {
  const clean1 = v1.replace(/^v/i, '').split('-');
  const clean2 = v2.replace(/^v/i, '').split('-');
  const p1 = clean1[0].split('.').map(n => Number.parseInt(n, 10) || 0);
  const p2 = clean2[0].split('.').map(n => Number.parseInt(n, 10) || 0);

  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const val1 = p1[i] || 0;
    const val2 = p2[i] || 0;
    if (val1 > val2) return 1;
    if (val1 < val2) return -1;
  }
  return 0;
};

const processVersionUpdateCmd = (parts: string[], store: any, ctx: CommandContext): boolean => {
  const currentVersion = store.simulatedCurrentVersion || store.appVersion || APP_VERSION;
  const defaultTarget = getNextMinorVersion(currentVersion);
  const targetVersion = (parts[3] || defaultTarget).replace(/^v/i, '');

  if (compareVersions(targetVersion, currentVersion) <= 0) {
    ctx.addActivityLog(`[Dev-Mode Warning] Target update version (v${targetVersion}) cannot be equal or lower than current version (v${currentVersion}). Please reinstall application if you need to use previous version.`);
    ctx.addActivityLog(`Update simulation cancelled.`);
    return true;
  }

  const releaseUrl = 'https://github.com/dhanyn10/kube-simulator/releases';
  store.setSimulatedUpdateInfo({ latestVersion: targetVersion, releaseUrl });
  ctx.addActivityLog(`[Dev-Mode Activated] Simulated New Version v${targetVersion} Available!`);
  ctx.addActivityLog(`Check the top-right MenuBar for the new Update button.`);
  return true;
};

const processVersionCurrentCmd = (parts: string[], store: any, ctx: CommandContext): boolean => {
  const targetVersion = parts[3]?.replace(/^v/i, '') || null;
  const currentAssumed = store.simulatedCurrentVersion || store.appVersion || APP_VERSION;

  if (!targetVersion) {
    ctx.addActivityLog(`[Dev-Mode Status] Current assumed version: v${currentAssumed}`);
    return true;
  }

  const updateInfo = store.simulatedUpdateInfo;
  if (updateInfo && compareVersions(updateInfo.latestVersion, targetVersion) <= 0) {
    store.setSimulatedUpdateInfo(null);
  }

  store.setSimulatedCurrentVersion(targetVersion);
  ctx.addActivityLog(`[Dev-Mode Activated] Current version set to v${targetVersion}.`);
  return true;
};

const processAdminCommands = (cmd: string, cmdLower: string, ctx: CommandContext): boolean => {
  const store = ctx.getStoreState();
  const parts = cmd.trim().split(/\s+/);

  if (cmdLower === 'try version update' || cmdLower.startsWith('try version update ')) {
    return processVersionUpdateCmd(parts, store, ctx);
  }

  if (cmdLower === 'try version current' || cmdLower.startsWith('try version current ')) {
    return processVersionCurrentCmd(parts, store, ctx);
  }

  if (cmdLower === 'try version clear') {
    store.setSimulatedCurrentVersion(null);
    ctx.addActivityLog(`[Dev-Mode Deactivated] Cleared simulated current version.`);
    return true;
  }

  if (['try clear', 'try update clear', 'noupdate'].includes(cmdLower)) {
    store.setSimulatedUpdateInfo(null);
    store.setSimulatedCurrentVersion(null);
    ctx.addActivityLog(`[Dev-Mode Deactivated] Cleared all simulated version settings.`);
    return true;
  }

  if (cmdLower === 'try status') {
    const updateInfo = store.simulatedUpdateInfo;
    const currentVer = store.simulatedCurrentVersion || store.appVersion || APP_VERSION;
    const updateText = updateInfo ? 'v' + updateInfo.latestVersion : 'None';
    ctx.addActivityLog(`[Dev-Mode Status] Authenticated: true | Current Version: v${currentVer} | Simulated Update: ${updateText}`);
    return true;
  }

  ctx.addActivityLog(`Unknown command. Available admin commands: try version update <version>, try version current <version>, try version clear, try clear, try status, exit/logout`);
  return true;
};

/**
 * Handles the admin / "secret mode" command family.
 *
 * Covers password entry while a password is pending, `kubesim admin` to start
 * authentication, `exit`/`logout` to end an authenticated session, and the
 * `try ...` simulation commands (dispatched to `processAdminCommands`). While
 * authenticated, all standard kubectl commands are blocked except `help`.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (store accessors + logging).
 * @returns True if the command was consumed by admin handling; false when the
 *   command should fall through to regular command handling.
 */
export const handleAdminCommands = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const store = ctx.getStoreState();
  const isAdminAuth = store.isAdminAuthenticated;

  if (store.isAwaitingAdminPassword) {
    return processAdminPasswordEntry(cmd, ctx);
  }

  const cmdLower = cmd.trim().toLowerCase();

  if (cmdLower === 'kubesim admin') {
    if (isAdminAuth) {
      ctx.addActivityLog(`[Admin] Already authenticated in admin mode.`);
    } else {
      ctx.addActivityLog(`[Admin Authentication] Please enter admin password:`);
      ctx.setStoreState({ isAwaitingAdminPassword: true });
    }
    return true;
  }

  if (['exit', 'logout', 'admin logout'].includes(cmdLower) && isAdminAuth) {
    ctx.setStoreState({ isAdminAuthenticated: false });
    ctx.addActivityLog(`[Admin Session Closed] Logged out from admin mode. Returned to standard Kubernetes CLI mode.`);
    return true;
  }

  if (cmdLower.startsWith('try ')) {
    if (!isAdminAuth) {
      ctx.addActivityLog(`[Warning] Admin mode is inactive. Standard Kubernetes CLI tools cannot execute try commands.`);
      ctx.addActivityLog(`Please authenticate first via "kubesim admin".`);
      return true;
    }
    return processAdminCommands(cmd, cmdLower, ctx);
  }

  if (isAdminAuth) {
    if (cmdLower === 'help') {
      return false;
    }
    ctx.addActivityLog(`[Warning] You are currently in Admin Mode. Standard Kubernetes user commands are disabled.`);
    ctx.addActivityLog(`Type "logout" or "exit" to leave Admin Mode and return to standard CLI.`);
    return true;
  }

  return false;
};

const splitWhitespace = (input: string): string[] => {
  const tokens: string[] = [];
  let current = '';
  for (const ch of input.trim()) {
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
};

const isAllowedChars = (value: string, extraChars: string): boolean => {
  if (!value) return false;
  const lower = value.toLowerCase();
  for (const ch of lower) {
    const isAlnum = (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'z');
    if (!isAlnum && !extraChars.includes(ch)) return false;
  }
  return true;
};

const isUnsignedInteger = (value: string): boolean => {
  if (!value) return false;
  for (const ch of value) {
    if (ch < '0' || ch > '9') return false;
  }
  return true;
};

const parseKindSlashName = (token: string): { kind: string; name: string } | null => {
  const slash = token.indexOf('/');
  if (slash <= 0 || slash === token.length - 1 || token.includes('/', slash + 1)) return null;
  const kind = token.slice(0, slash).toLowerCase();
  const name = token.slice(slash + 1).toLowerCase();
  if (!isAllowedChars(kind, '-') || !isAllowedChars(name, '-')) return null;
  return { kind, name };
};

const startsWithKeyword = (tokens: string[], keywords: string[]): boolean =>
  tokens.slice(0, keywords.length).every((token, index) => token.toLowerCase() === keywords[index]);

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

/**
 * Handles 'kubectl rollout status deployment/<name>' commands.
 *
 * Reports the in-progress rollout status for a deployment that is currently
 * rolling out, or that the rollout completed successfully. Logs a NotFound
 * error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleRolloutStatusCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+rollout\s+status\s+(deploy(?:ment)?)\/([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    if (foundNode.data.isRollingUpdate) {
      ctx.addActivityLog(`Waiting for deployment "${foundNode.data.label || foundNode.id}" rollout to finish: ${foundNode.data.rolloutStatus || 'Updating replicas...'}`);
    } else {
      ctx.addActivityLog(`deployment "${foundNode.data.label || foundNode.id}" successfully rolled out`);
    }
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl rollout history deployment/<name>' commands.
 *
 * Prints a REVISION / CHANGE-CAUSE table derived from the node's
 * `rolloutRevisions`, falling back to the current image as revision 1. Logs a
 * NotFound error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleRolloutHistoryCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+rollout\s+history\s+(deploy(?:ment)?)\/([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    const revisions = foundNode.data.rolloutRevisions || [foundNode.data.image || 'nginx:latest'];
    ctx.addActivityLog(`REVISION  CHANGE-CAUSE`);
    revisions.forEach((rev: string, index: number) => {
      ctx.addActivityLog(`${index + 1}         kubectl set image deployment/${foundNode.data.label || foundNode.id} to ${rev}`);
    });
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl rollout undo deployment/<name>' commands.
 *
 * Rolls the deployment back to its previous revision by re-applying the
 * second-to-last entry of `rolloutRevisions` as a new rolling update. When fewer
 * than two revisions exist, logs that there is nothing to roll back to. Logs a
 * NotFound error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, updateNodeData, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleRolloutUndoCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+rollout\s+undo\s+(deploy(?:ment)?)\/([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    const revisions = foundNode.data.rolloutRevisions || [];
    if (revisions.length < 2) {
      ctx.addActivityLog(`[rollout] No previous revision found to rollback.`);
      return true;
    }
    const previousImage = revisions[revisions.length - 2];
    const newRevisions = [...revisions, previousImage];

    ctx.updateNodeData(foundNode.id, {
      rolloutTargetImage: previousImage,
      originalImage: foundNode.data.image,
      isRollingUpdate: true,
      rolloutStatus: `Updating 0/${foundNode.data.replicas || 1} replicas...`,
      rolloutRevisions: newRevisions,
    });

    ctx.addActivityLog(`deployment.apps/${foundNode.data.label || foundNode.id} rolled back to revision ${revisions.length - 1} (${previousImage})`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl delete deployment|statefulset|sts <name>' commands.
 *
 * Removes the matching Deployment or StatefulSet node from the canvas and logs
 * the deletion. Logs a NotFound error when no such workload exists.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, deleteNodes, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDeleteDeploymentCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+delete\s+(deploy(?:ment)?|statefulset|sts)\s+([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, ['Deployment', 'StatefulSet']);

  if (foundNode) {
    const label = getNodeData(foundNode).label || foundNode.id;
    ctx.deleteNodes([foundNode]);
    ctx.addActivityLog(`${foundNode.type.toLowerCase()} "${label}" deleted`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl delete service <name>' commands.
 *
 * Removes the matching Service node from the canvas and logs the deletion.
 * Logs a NotFound error when no such service exists.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, deleteNodes, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDeleteServiceCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+delete\s+service\s+([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[1].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, ['Service']);

  if (foundNode) {
    const label = getNodeData(foundNode).label || foundNode.id;
    ctx.deleteNodes([foundNode]);
    ctx.addActivityLog(`service "${label}" deleted`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): service "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl delete pod <name>' commands.
 *
 * Deletes the Pod from the canvas. When the pod is attached to a Deployment or ReplicaSet,
 * triggers the simulated ReplicaSet self-healing flow (replacement pod is recreated via
 * `syncDeployment`) instead of a plain delete. Logs a NotFound error when the pod isn't found.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, deleteNodes, setState, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDeletePodCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+delete\s+(pod|pods)\s+([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Pod');

  if (foundNode) {
    ctx.addActivityLog(`pod "${foundNode.data.label || foundNode.id}" deleted`);

    if (foundNode.parentId) {
      const parent = ctx.nodes.find(n => n.id === foundNode.parentId);
      if (parent?.type === 'Deployment' || parent?.type === 'ReplicaSet') {
        ctx.addActivityLog(`[self-healing] ReplicaSet controller detected 1 terminated pod!`);
        ctx.addActivityLog(`[self-healing] Creating a new replacement pod automatically to satisfy desired replicas...`);

        const filteredNodes = ctx.nodes.filter(n => n.id !== foundNode.id);
        const store = ctx.getStoreState();
        const { updatedDeployment, laidOut } = syncDeployment(parent, filteredNodes, 0, () => store);

        const syncedLaidOut = laidOut.map(p => {
          const isNew = !filteredNodes.some(fn => fn.id === p.id);
          if (isNew) {
            return {
              ...p,
              data: {
                ...p.data,
                status: 'pending',
                pendingTicks: 0,
              }
            };
          }
          return p;
        });

        const finalNodes = [
          ...filteredNodes.filter(n => n.id !== parent.id && n.parentId !== parent.id),
          updatedDeployment,
          ...syncedLaidOut
        ];

        ctx.setStoreState({ nodes: finalNodes });
      } else {
        ctx.deleteNodes([foundNode]);
      }
    } else {
      ctx.deleteNodes([foundNode]);
    }
  } else {
    ctx.addActivityLog(`Error from server (NotFound): pod "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl get all' — prints a combined status table of pods, deployments,
 * services, ingresses, HPA (both standalone and attached), statefulsets, namespaces,
 * and persistentvolumeclaims found on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, isSimulating, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleGetAllCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+get\s+all$/i.exec(cmd.trim());
  if (!match) return false;

  ctx.addActivityLog(`${"NAME".padEnd(38)} READY   STATUS              RESTARTS   AGE`);

  const pods = ctx.nodes.filter(n => n.type === 'Pod');
  pods.forEach(p => {
    const name = p.data.label || p.id;
    const { ready, displayStatus } = getPodDisplayStatus(getNodeData(p).status, ctx.isSimulating);
    ctx.addActivityLog(`pod/${String(name).padEnd(34)} ${ready.padEnd(7)} ${displayStatus.padEnd(19)} 0          1m`);
  });

  const deploys = ctx.nodes.filter(n => n.type === 'Deployment');
  if (deploys.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} READY   UP-TO-DATE   AVAILABLE   AGE`);
    deploys.forEach(d => {
      const name = d.data.label || d.id;
      const replicas = d.data.replicas || 1;
      const status = ctx.isSimulating ? `${replicas}/${replicas}` : `0/${replicas}`;
      ctx.addActivityLog(`deployment.apps/${String(name).padEnd(22)} ${status.padEnd(7)} ${String(replicas).padEnd(12)} ${String(ctx.isSimulating ? replicas : 0).padEnd(11)} 2m`);
    });
  }

  const svcs = ctx.nodes.filter(n => n.type === 'Service');
  if (svcs.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)      AGE`);
    svcs.forEach(s => {
      const name = s.data.label || s.id;
      const port = s.data.port || 80;
      ctx.addActivityLog(`service/${String(name).padEnd(30)} ClusterIP   10.96.4.52   <none>        ${port}/TCP   3m`);
    });
  }

  const ingresses = ctx.nodes.filter(n => n.type === 'Ingress');
  if (ingresses.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} CLASS    HOSTS           ADDRESS   PORTS   AGE`);
    ingresses.forEach(i => {
      const name = i.data.label || i.id;
      const host = getNodeData(i).ingressHost || DEFAULT_LOCAL_INGRESS_HOST;
      ctx.addActivityLog(`ingress.networking.k8s.io/${String(name).padEnd(12)} nginx    ${host.padEnd(15)}           80      4m`);
    });
  }

  const hpas = ctx.nodes.filter(n => n.type === 'HPA');
  const attachedHpas: { name: string; owner: string; min: number; max: number }[] = [];
  ctx.nodes.forEach(n => {
    if (Array.isArray(n.data?.hpas)) {
      n.data.hpas.forEach((h: any) => {
        attachedHpas.push({
          name: h.name,
          owner: getNodeData(n).label || n.id,
          min: h.minReplicas || HPA_DEFAULT_MIN_REPLICAS,
          max: h.maxReplicas || HPA_DEFAULT_MAX_REPLICAS,
        });
      });
    }
  });

  if (hpas.length > 0 || attachedHpas.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} REFERENCE               TARGETS         MINPODS   MAXPODS   REPLICAS   AGE`);
    hpas.forEach(h => {
      const name = h.data.label || h.id;
      ctx.addActivityLog(`horizontalpodautoscaler.autoscaling/${String(name).padEnd(2)} Deployment/api-dep     12%/${HPA_DEFAULT_TARGET_CPU}%         ${h.data.minReplicas || HPA_DEFAULT_MIN_REPLICAS}         ${h.data.maxReplicas || HPA_DEFAULT_MAX_REPLICAS}        3          5m`);
    });
    attachedHpas.forEach(ah => {
      ctx.addActivityLog(`horizontalpodautoscaler.autoscaling/${String(ah.name).padEnd(2)} Deployment/${ah.owner.padEnd(10)} 12%/${HPA_DEFAULT_TARGET_CPU}%         ${ah.min}         ${ah.max}        3          5m`);
    });
  }

  const statefulSets = ctx.nodes.filter(node => node.type === 'StatefulSet');
  if (statefulSets.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} READY   UP-TO-DATE   AVAILABLE   AGE`);
    statefulSets.forEach(statefulSet => {
      const name = statefulSet.data.label || statefulSet.id;
      const replicas = statefulSet.data?.replicas || 1;
      ctx.addActivityLog(`${String(name).padEnd(38)} ${String(ctx.isSimulating ? replicas : 0).padEnd(7)} ${String(replicas).padEnd(12)} ${String(replicas).padEnd(11)} 2m`);
    });
  }

  const namespaces = ctx.nodes.filter(node => node.type === 'Namespace');
  if (namespaces.length > 0) {
    ctx.addActivityLog(`\n${'NAME'.padEnd(38)} STATUS`);
    namespaces.forEach(namespaceNode => {
      const name = namespaceNode.data.label || namespaceNode.id;
      ctx.addActivityLog(`${String(name).padEnd(38)} ${String(namespaceNode.data?.status || 'Active')}`);
    });
  }

  const pvcs = ctx.nodes.filter(node => node.type === 'PVC');
  if (pvcs.length > 0) {
    ctx.addActivityLog(`\n${'NAME'.padEnd(38)} SIZE    STATUS    ACCESSMODES`);
    pvcs.forEach(pvcNode => {
      const name = pvcNode.data.label || pvcNode.id;
      const size = String((pvcNode.data as any)?.storageCapacity || (pvcNode.data as any)?.size || '-');
      const status = String((pvcNode.data as any)?.pvcStatus || '-');
      const modes = Array.isArray((pvcNode.data as any)?.accessMode) ? (pvcNode.data as any).accessMode.join(',') : '-';
      ctx.addActivityLog(`${String(name).padEnd(38)} ${size.padEnd(8)} ${status.padEnd(9)} ${modes}`);
    });
  }

  return true;
};

/**
 * Handles 'kubectl get roles', 'kubectl get rolebindings' and 'kubectl get rb'.
 *
 * Reads every role attached to a canvas node via `data.roles`. For role bindings
 * it prints the simulated `<role>-binding` name, referenced role and subject
 * users; otherwise it prints the role, its owner and assigned IAM users. Logs a
 * hint when no roles exist.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleGetRolesCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+get\s+(roles?|rolebindings?|rb)\b/i.exec(cmd.trim());
  if (!match) return false;

  const attached = extractAttachedResources<any>(ctx.nodes, 'roles');
  const allRoles = attached.map(({ item: r, ownerLabel }) => ({
    name: r.name,
    owner: ownerLabel,
    rules: r.rules || [],
    assignedUsers: r.assignedUsers || [],
  }));

  const resType = match[1].toLowerCase();
  if (resType.startsWith('rolebinding') || resType === 'rb') {
    if (allRoles.length === 0) {
      ctx.addActivityLog('No rolebindings found on the canvas.');
      return true;
    }
    ctx.addActivityLog(`${"NAME".padEnd(30)} ROLE                  SUBJECTS (IAM USERS)             AGE`);
    allRoles.forEach((r) => {
      const bindingName = r.name + '-binding';
      const subjectsStr = r.assignedUsers.length > 0
        ? r.assignedUsers.map((u) => `User/${u}`).join(', ')
        : 'ServiceAccount/default';
      ctx.addActivityLog(`${String(bindingName).padEnd(30)} ${String(r.name).padEnd(21)} ${String(subjectsStr).padEnd(32)} 2m`);
    });
    return true;
  }

  if (allRoles.length === 0) {
    ctx.addActivityLog('No roles found on the canvas.');
    return true;
  }
  ctx.addActivityLog(`${"NAME".padEnd(30)} ATTACHED TO           ASSIGNED IAM USERS     CREATED AT`);
  allRoles.forEach((r) => {
    const usersStr = r.assignedUsers.length > 0 ? r.assignedUsers.join(', ') : '<none>';
    ctx.addActivityLog(`${String(r.name).padEnd(30)} ${String(r.owner).padEnd(21)} ${String(usersStr).padEnd(22)} 2m ago`);
  });
  return true;
};

const handleDescribeRoleDetails = (roleObj: any, targetKind: string, targetName: string, ctx: CommandContext) => {
  if (targetKind.startsWith('rolebinding') || targetKind === 'rb' || targetName.endsWith('-binding')) {
    const bindingName = roleObj.name + '-binding';
    ctx.addActivityLog(`Name:         ${bindingName}`);
    ctx.addActivityLog(`Namespace:    default`);
    ctx.addActivityLog(`RoleRef:      Role/${roleObj.name}`);
    ctx.addActivityLog(`Attached To:  ${roleObj.owner}`);
    ctx.addActivityLog(`Subjects:`);
    if (roleObj.assignedUsers.length === 0) {
      ctx.addActivityLog(`  <none>`);
    } else {
      roleObj.assignedUsers.forEach((u: string) => {
        ctx.addActivityLog(`  Kind: User, Name: ${u}`);
      });
    }
    return;
  }

  ctx.addActivityLog(`Name:               ${roleObj.name}`);
  ctx.addActivityLog(`Namespace:          default`);
  ctx.addActivityLog(`Attached To:        ${roleObj.owner}`);
  ctx.addActivityLog(`Assigned IAM Users: ${roleObj.assignedUsers.length > 0 ? roleObj.assignedUsers.join(', ') : '<none>'}`);
  ctx.addActivityLog(`PolicyRule:`);
  ctx.addActivityLog(`  Resources  Group  Verbs`);
  ctx.addActivityLog(`  ---------  -----  -----`);
  roleObj.rules.forEach((rule: any) => {
    const res = (rule.resources || []).join(', ');
    const grp = (rule.apiGroups || ['']).join(', ') || '""';
    const vrb = (rule.verbs || []).join(', ');
    ctx.addActivityLog(`  ${res.padEnd(10)} ${grp.padEnd(6)} [${vrb}]`);
  });
};

/**
 * Handles 'kubectl describe role|rolebinding|rb [<name>]' commands.
 *
 * Without a name, prints summary blocks for every role (or its generated
 * `<role>-binding` when a binding kind was requested). With a name, matches it
 * case-insensitively against each role's `name`, `id` or `<name>-binding` and
 * prints either the binding's RoleRef/Subjects or the role's policy rules.
 * Logs a NotFound error when nothing matches.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDescribeRoleCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+describe\s+(rolebindings?|roles?|rb)\b(?:\s+([a-z0-9-]+))?/i.exec(cmd.trim());
  if (!match) return false;

  const targetKind = match[1].toLowerCase();
  const targetName = match[2] ? match[2].toLowerCase() : '';

  const attached = extractAttachedResources<any>(ctx.nodes, 'roles');
  const allRoles = attached.map(({ item: r, ownerLabel }) => ({
    name: r.name,
    owner: ownerLabel,
    rules: r.rules || [],
    assignedUsers: r.assignedUsers || [],
  }));

  if (!targetName) {
    if (allRoles.length === 0) {
      const kindLabel = targetKind.startsWith('rolebinding') || targetKind === 'rb' ? 'rolebindings' : 'roles';
      ctx.addActivityLog(`No ${kindLabel} found on the canvas.`);
      return true;
    }

    if (targetKind.startsWith('rolebinding') || targetKind === 'rb') {
      allRoles.forEach((roleObj) => {
        const bindingName = roleObj.name + '-binding';
        ctx.addActivityLog(`Name:         ${bindingName}`);
        ctx.addActivityLog(`Namespace:    default`);
        ctx.addActivityLog(`RoleRef:      Role/${roleObj.name}`);
        ctx.addActivityLog(`Attached To:  ${roleObj.owner}`);
        const subjectsStr = roleObj.assignedUsers.length > 0
          ? roleObj.assignedUsers.map(u => 'User/' + u).join(', ')
          : 'ServiceAccount/default';
        ctx.addActivityLog(`Subjects:     ${subjectsStr}`);
        ctx.addActivityLog(`---`);
      });
      return true;
    }

    allRoles.forEach((roleObj) => {
      ctx.addActivityLog(`Name:               ${roleObj.name}`);
      ctx.addActivityLog(`Namespace:          default`);
      ctx.addActivityLog(`Attached To:        ${roleObj.owner}`);
      ctx.addActivityLog(`Assigned IAM Users: ${roleObj.assignedUsers.length > 0 ? roleObj.assignedUsers.join(', ') : '<none>'}`);
      ctx.addActivityLog(`---`);
    });
    return true;
  }

  let foundRole: { name: string; owner: string; rules: any[]; assignedUsers: string[] } | null = null;

  ctx.nodes.forEach((n) => {
    if (Array.isArray(n.data?.roles)) {
      n.data.roles.forEach((r: any) => {
        const isRoleMatch = r.name.toLowerCase() === targetName || r.id?.toLowerCase() === targetName;
        const isBindingMatch = (r.name.toLowerCase() + '-binding') === targetName;
        if (isRoleMatch || isBindingMatch) {
          foundRole = { name: r.name, owner: getNodeData(n).label || n.id, rules: r.rules || [], assignedUsers: r.assignedUsers || [] };
        }
      });
    }
  });

  if (foundRole) {
    handleDescribeRoleDetails(foundRole, targetKind, targetName, ctx);
  } else {
    const kindLabel = targetKind.startsWith('rolebinding') || targetKind === 'rb' ? 'rolebinding' : 'role';
    ctx.addActivityLog(`Error from server (NotFound): ${kindLabel} "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl describe deployment [<name>]' commands.
 *
 * Without a name, prints a compact summary per Deployment on the canvas. With a
 * name, prints full details for the matching deployment including labels,
 * selector, replica counts, rolling-update strategy, container image/limits,
 * environment variables (`printNodeEnvironment`) and a sample event line. Logs a
 * NotFound error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, isSimulating, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDescribeDeploymentCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+describe\s+(deploy(?:ment)?)(?:\s+([a-z0-9-]+))?/i.exec(cmd.trim());
  if (!match) return false;

  const targetName = match[2] ? match[2].toLowerCase() : '';
  const deploys = ctx.nodes.filter(n => n.type === 'Deployment');

  if (!targetName) {
    if (deploys.length === 0) {
      ctx.addActivityLog('No deployments found on the canvas.');
      return true;
    }
    deploys.forEach(foundNode => {
      const name = foundNode.data?.label || foundNode.id;
      const replicas = foundNode.data?.replicas || 1;
      const image = foundNode.data?.image || 'nginx:latest';
      ctx.addActivityLog(`Name:                   ${name}`);
      ctx.addActivityLog(`Namespace:              default`);
      ctx.addActivityLog(`Replicas:               ${replicas} desired | ${replicas} updated | ${replicas} total`);
      ctx.addActivityLog(`Image:                  ${image}`);
      ctx.addActivityLog(`---`);
    });
    return true;
  }

  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    const name = foundNode.data.label || foundNode.id;
    const replicas = foundNode.data.replicas || 1;
    const image = foundNode.data.image || 'nginx:latest';
    const cpu = foundNode.data.cpuLimit || '500m';
    const memory = foundNode.data.memoryLimit || '256Mi';

    ctx.addActivityLog(`Name:                   ${name}`);
    ctx.addActivityLog(`Namespace:              default`);
    ctx.addActivityLog(`CreationTimestamp:      Mon, 01 Jan 2026 00:00:00 +0000`);
    ctx.addActivityLog(`Labels:                 app=${name}`);
    ctx.addActivityLog(`Selector:               app=${name}`);
    ctx.addActivityLog(`Replicas:               ${replicas} desired | ${replicas} updated | ${replicas} total | ${ctx.isSimulating ? replicas : 0} available`);
    ctx.addActivityLog(`StrategyType:           RollingUpdate`);
    ctx.addActivityLog(`RollingUpdateStrategy:  25% max unavailable, 25% max surge`);
    ctx.addActivityLog(`Pod Template:`);
    ctx.addActivityLog(`  Labels:  app=${name}`);
    ctx.addActivityLog(`  Containers:`);
    ctx.addActivityLog(`   app-container:`);
    ctx.addActivityLog(`    Image:        ${image}`);
    ctx.addActivityLog(`    Limits:`);
    ctx.addActivityLog(`      cpu:        ${cpu}`);
    ctx.addActivityLog(`      memory:     ${memory}`);
    printNodeEnvironment(foundNode.data, ctx.addActivityLog);
    ctx.addActivityLog(`Events:`);
    ctx.addActivityLog(`  Type    Reason             Age   From                   Message`);
    ctx.addActivityLog(`  ----    ------             ----  ----                   -------`);
    ctx.addActivityLog(`  Normal  ScalingReplicaSet  2m    deployment-controller  Scaled up replica set ${name}-7b64 to ${replicas}`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};


/**
 * Handles 'kubectl exec <pod> -- env' and interactive container shell execution commands.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context.
 * @returns True if command was matched and handled; false otherwise.
 */
export const handleExecCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const trimmed = cmd.trim();
  const match = /^kubectl\s+exec(?:\s+-[a-z]+)?\s+([a-z0-9-]+)/i.exec(trimmed);
  if (!match) return false;

  const targetPod = match[1].toLowerCase();
  const rest = trimmed.slice(match[0].length).trim();
  const unescaped = rest.startsWith('--') ? rest.slice(2).trim() : rest;
  const subCmd = (unescaped || 'env').toLowerCase();

  const foundNode = findNodeByTargetName(ctx.nodes, targetPod, ['Pod', 'Deployment']);
  if (!foundNode) {
    ctx.addActivityLog(`Error from server (NotFound): pods "${targetPod}" not found`);
    return true;
  }

  if (subCmd === 'sh' || subCmd === 'bash') {
    ctx.addActivityLog(`Connected to container "app-container" in pod "${targetPod}".`);
    ctx.addActivityLog(`(Simulated shell session. Type "env" to view environment variables or "exit" to disconnect)`);
    return true;
  }

  printContainerEnv(foundNode, ctx.addActivityLog);
  return true;
};

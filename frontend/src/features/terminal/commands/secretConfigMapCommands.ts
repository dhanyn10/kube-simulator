import { extractAttachedResources } from '../log/nodeLookup';
import { CommandContext, getNodeData } from '../commandContext';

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
